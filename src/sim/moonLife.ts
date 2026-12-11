// Vida bajo el hielo (fase 10, anexo 1 § 2): en una luna con océano bajo el hielo la vida no
// necesita zona templada (la calienta la marea) y tiene el agua asegurada. Aparece más despacio
// (`underIce.stableMy` de data/moons.json), no pasa de Vida compleja y las supernovas y los rayos
// gamma no la tocan: las catástrofes solo recorren world.planets, y aquí se apunta que resistió.
// Desde fuera no se sabe que hay océano hasta que una civilización Espacial del sistema lo sondea
// o la vida brilla por las grietas (`moon_ocean_found`). Reglas puras en src/rules/life.ts.
import type { Rules } from '../rules/config';
import {
  UNDER_ICE_TYPE,
  checkAdvance,
  glowsThroughIce,
  stabilityAfter,
  stageIndex,
  underIceCap,
  underIceDue,
  underIceMeets,
} from '../rules/life';
import { MOONS } from '../rules/moons';
import type { Body } from './bodies';
import type { Catastrophe } from './catastrophes';
import type { SimEvent } from './events';
import { findCiv, planetCivIds } from './civ';
import { emitEarlyStage, startLife } from './lifeState';
import { planetName, rememberPlanet, type Planet } from './planets';
import { emit, findBody, type World } from './state';

export function isUnderIce(p: Planet): boolean {
  return p.moon !== undefined && p.type === UNDER_ICE_TYPE;
}

/** Se sabe que tiene océano: punto azul en la vista, historia y diario. */
export function markOceanFound(
  world: World,
  m: Planet,
  by: 'probe' | 'glow' | 'opened',
  civ?: { id: number; name: string },
): void {
  if (!m.moon || m.moon.oceanFound) return;
  m.moon.oceanFound = true;
  rememberPlanet(m, { year: world.year, kind: 'ocean_found', from: by, who: civ?.name });
  const host = findBody(world, m.hostId);
  emit(world, {
    type: 'moon_ocean_found',
    id: m.id,
    planetId: m.hostPlanetId,
    hostId: m.hostId,
    by,
    civId: civ?.id ?? null,
    civ: civ?.name,
    hasLife: m.life !== null,
    name: planetName(m),
    x: host?.x,
    y: host?.y,
  });
}

/** Microbios → vida compleja, sin pasar del tope; con la vida compleja brilla por las grietas. */
function advance(world: World, rules: Rules, m: Planet, host: Body, years: number): void {
  const life = m.life!;
  if (life.stage < underIceCap(rules)) {
    life.stageYears += years;
    const adv = checkAdvance(life.stage, life.stageYears, m.stableYears, m.elements, rules);
    if (adv.ok) {
      life.stage++;
      life.stageYears = 0;
      emitEarlyStage(world, rules, m, host, 'time');
    }
  }
  if (glowsThroughIce(life.stage, rules)) markOceanFound(world, m, 'glow');
}

/** Una civilización desde `underIce.probeFrom` con algún planeta en el sistema sondea sus lunas. */
function probe(world: World, rules: Rules, m: Planet): void {
  if (m.moon?.oceanFound) return;
  const from = stageIndex(MOONS.underIce.probeFrom, rules);
  for (const civ of world.civs) {
    if (civ.stage < from) continue;
    const here = world.planets.some(
      (p) => p.hostId === m.hostId && planetCivIds(p).includes(civ.id),
    );
    if (!here) continue;
    markOceanFound(world, m, 'probe', civ);
    return;
  }
}

/** Una comprobación de la vida en las lunas (la llama updateLife con los años pasados). */
export function checkMoons(world: World, rules: Rules, years: number): void {
  for (const m of world.moons) {
    if (!isUnderIce(m)) continue;
    const host = findBody(world, m.hostId);
    if (!host) continue;
    m.stableYears = stabilityAfter(
      m.stableYears,
      underIceMeets({ planetType: m.type, elements: m.elements }, rules),
      years,
    );
    if (!m.life) {
      if (rules.laws.lifeEase > 0 && underIceDue(m.stableYears, rules)) {
        startLife(world, m, host);
        emit(world, {
          type: 'moon_life_started',
          id: m.id,
          planetId: m.hostPlanetId,
          hostId: host.id,
          name: planetName(m),
          x: host.x,
          y: host.y,
        });
      }
    } else if (m.life.civId === null && rules.laws.lifeEase > 0) {
      advance(world, rules, m, host, years);
    }
    probe(world, rules, m);
  }
}

/**
 * Una catástrofe que no llega bajo el hielo (`underIce.immuneTo`): la vida de las lunas con océano
 * a su alcance resiste, y queda en su historia y en el diario (`life_survived` con `underIce`).
 */
export function shieldMoons(world: World, rules: Rules, e: SimEvent, kind: Catastrophe): void {
  if (!MOONS.underIce.immuneTo.includes(kind.id)) return;
  for (const m of world.moons) {
    if (!m.life || !isUnderIce(m)) continue;
    const host = findBody(world, m.hostId);
    if (!host || !kind.reaches(e, m, host, rules)) continue;
    rememberPlanet(m, { year: world.year, kind: 'survived', cause: kind.id, from: 'under_ice' });
    emit(world, {
      type: 'life_survived',
      id: m.id,
      civId: null,
      cause: kind.id,
      underIce: true,
      stage: rules.life.stages[m.life.stage]?.id,
      name: findCiv(world, m.life.civId)?.name ?? planetName(m),
      x: host.x,
      y: host.y,
    });
  }
}
