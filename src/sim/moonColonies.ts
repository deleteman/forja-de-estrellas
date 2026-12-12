// Lunas colonizadas (fase 10, anexo 1 § 2). Una civilización Espacial coloniza primero las lunas
// de su planeta natal y luego las heladas de los gigantes de sus sistemas. En las de
// `colony.types` (data/moons.json) pone una colonia normal (colonize de expansion.ts: cúpulas,
// guerras, sistemas). En una luna con océano bajo el hielo (`colony.baseTypes`) pone una base
// sobre el hielo (`moon.base`) que deja la vida de debajo como está y, a los `colony.probeMy` M años,
// la sondea (`moon_probed`). La base se pierde si su civilización desaparece o deja el sistema.
// Nada aquí dibuja; expansion.ts lo llama.
import type { Rules } from '../rules/config';
import { scorching } from '../rules/exodus';
import {
  baseProbeYear,
  isIcyMoonType,
  moonTakesBase,
  moonTakesColony,
} from '../rules/moons';
import { displayName, isAliveStar } from './bodies';
import { findCiv, type Civ } from './civ';
import { markOceanFound } from './moonLife';
import { inFallout, planetClimate, planetName, rememberPlanet, type Planet } from './planets';
import { emit, findBody, type World } from './state';

/** ¿Se puede poner una colonia normal en esta luna? Vacía, de `colony.types`, sin radiación ni abrasar. */
export function colonizableMoon(world: World, m: Planet, rules: Rules): boolean {
  if (!m.moon || m.life || !moonTakesColony(m.type) || inFallout(world, m)) return false;
  const host = findBody(world, m.hostId);
  return !host || !scorching(planetClimate(m, host, rules).tempK, rules);
}

/** ¿Admite una base sobre el hielo? (océano bajo el hielo, sin base todavía). */
export function baseableMoon(m: Planet): boolean {
  return m.moon !== undefined && m.moon.base === undefined && moonTakesBase(m.type);
}

/** Las lunas de una estrella que se pueden colonizar (para reclamar un sistema nuevo). */
export function colonizableMoonsOf(world: World, starId: number, rules: Rules): Planet[] {
  return world.moons
    .filter((m) => m.hostId === starId && colonizableMoon(world, m, rules))
    .sort((a, b) => a.distance - b.distance || a.moon!.orbit - b.moon!.orbit);
}

/**
 * Dónde pone la siguiente colonia de luna, en orden: las lunas de su planeta natal (la grande
 * primero) y luego las heladas de los gigantes de sus sistemas, las más cercanas a la estrella
 * primero. Solo estrellas vivas. Vacío si no le queda ninguna.
 */
export function moonTargets(world: World, rules: Rules, civ: Civ): Planet[] {
  const fits = (m: Planet) => colonizableMoon(world, m, rules) || baseableMoon(m);
  const alive = (m: Planet) => {
    const host = findBody(world, m.hostId);
    return host !== undefined && isAliveStar(host) && civ.systems.includes(m.hostId);
  };
  const home = world.moons
    .filter((m) => m.hostPlanetId === civ.homeId && alive(m) && fits(m))
    .sort((a, b) => Number(!!b.moon!.big) - Number(!!a.moon!.big) || a.moon!.orbit - b.moon!.orbit);
  const icy = world.moons
    .filter(
      (m) =>
        m.hostPlanetId !== civ.homeId &&
        m.moon!.giant &&
        isIcyMoonType(m.type) &&
        alive(m) &&
        fits(m),
    )
    .sort((a, b) => a.distance - b.distance || a.moon!.orbit - b.moon!.orbit);
  return [...home, ...icy];
}

/** Pone la base sobre el hielo: historia `base`, `civ_claimed` con `how: base`. */
export function placeBase(world: World, civ: Civ, m: Planet): void {
  if (!m.moon) return;
  m.moon.base = { civId: civ.id, since: world.year };
  rememberPlanet(m, { year: world.year, kind: 'base', who: civ.name });
  const host = findBody(world, m.hostId);
  emit(world, {
    type: 'civ_claimed',
    civId: civ.id,
    kind: 'planet',
    starId: m.hostId,
    planetId: m.id,
    name: civ.name,
    systems: civ.systems.length,
    star: host ? displayName(host) : undefined,
    planet: planetName(m),
    how: 'base',
    homeMoon: m.hostPlanetId === civ.homeId,
    x: host?.x,
    y: host?.y,
  });
}

/** Años que le faltan a la base para sondear el océano (null si no hay base o ya sondeó). */
export function probeLeftYears(world: World, m: Planet): number | null {
  const base = m.moon?.base;
  if (!base || base.probed) return null;
  return Math.max(0, baseProbeYear(base.since) - world.year);
}

/**
 * Cada comprobación: la base de una civilización que ya no existe o que dejó el sistema se pierde
 * (`moon_base_lost`); la que cumple `probeMy` sondea el océano (`moon_probed` con la etapa de la
 * vida de debajo, o null si no hay).
 */
export function updateBases(world: World, rules: Rules): void {
  for (const m of world.moons) {
    const base = m.moon?.base;
    if (!base) continue;
    const civ = findCiv(world, base.civId);
    const host = findBody(world, m.hostId);
    if (!civ || !host || !civ.systems.includes(m.hostId)) {
      delete m.moon!.base;
      rememberPlanet(m, { year: world.year, kind: 'base_lost', who: civ?.name });
      emit(world, {
        type: 'moon_base_lost',
        id: m.id,
        civId: base.civId,
        name: planetName(m),
        x: host?.x,
        y: host?.y,
      });
      continue;
    }
    if (base.probed || world.year < baseProbeYear(base.since)) continue;
    base.probed = true;
    markOceanFound(world, m, 'probe', civ);
    const s = m.life ? rules.life.stages[m.life.stage] : undefined;
    const stage = s?.id ?? null;
    // La historia lleva el nombre de la etapa («Vida compleja»): su texto no conoce las reglas.
    rememberPlanet(m, { year: world.year, kind: 'probed', value: s?.label ?? '', who: civ.name });
    emit(world, {
      type: 'moon_probed',
      id: m.id,
      planetId: m.hostPlanetId,
      civId: civ.id,
      civ: civ.name,
      stage,
      hasLife: m.life !== null,
      name: planetName(m),
      x: host.x,
      y: host.y,
    });
  }
}

/**
 * Lunas heladas de la civilización en un sistema (colonia o base): cada una acelera su
 * terraformación ahí (anexo 1 § 4).
 */
export function icyMoonsOf(world: World, civ: Civ, starId: number): number {
  return world.moons.filter(
    (m) =>
      m.hostId === starId &&
      isIcyMoonType(m.type) &&
      (m.moon?.base?.civId === civ.id || m.life?.civId === civ.id),
  ).length;
}
