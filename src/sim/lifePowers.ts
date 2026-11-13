// Lo que hacen en la simulación los poderes de vida (sección 8 del GDD): Sembrar vida, Bendecir,
// Maldecir, Plaga y el estallido de rayos gamma. La parte de gestos está en src/input/powers.
import { plagueLoss, rayReaches } from '../rules/civs';
import type { Rules } from '../rules/config';
import { lifeConditions, stageIndex } from '../rules/life';
import { advanceCiv, civPlace, civPlanets, findCiv, regressCiv, type Civ } from './civ';
import { loseSystem } from './expansion';
import { applyCatastrophes } from './life';
import { endLife, lifeFacts, startLife } from './lifeState';
import { inFallout, type Planet } from './planets';
import { emit, findBody, type World } from './state';

export type SeedResult = 'ok' | 'died' | 'has_life' | 'no_star';

/** Lo que mira Sembrar vida: tipo de planeta, zona templada, agua y los CHNOPS que faltan. */
export interface SeedCheck {
  /** El tipo de planeta admite vida (rules.life.types). */
  type: boolean;
  temperate: boolean;
  water: boolean;
  /** Elementos de rules.life.chnops que no tiene. */
  missing: number[];
  /** No está radiactivo por una guerra nuclear. */
  clean: boolean;
}

/** ¿Puede vivir aquí la vida sembrada? (null si no tiene estrella). */
export function seedCheck(world: World, rules: Rules, p: Planet): SeedCheck | null {
  const host = findBody(world, p.hostId);
  if (!host) return null;
  const f = lifeFacts(world, rules, p, host);
  const c = lifeConditions(f, rules);
  return {
    type: rules.life.types.includes(f.planetType),
    temperate: f.temperate,
    water: c.water,
    missing: rules.life.chnops.filter((z) => !f.elements.includes(z)),
    clean: !inFallout(world, p),
  };
}

export function seedFits(c: SeedCheck): boolean {
  return c.type && c.temperate && c.water && c.missing.length === 0 && c.clean;
}

/**
 * Sembrar vida: pone microbios. Si el planeta no es habitable, no tiene agua o le falta CHNOPS,
 * mueren enseguida (`life_ended` con causa `hostile`; la historia guarda qué faltó). Una estrella
 * que muere pronto no los mata al momento: mueren con ella (logro Ícaro). Los fogonazos de una
 * enana roja tampoco: si llegan, los matan después.
 */
export function seedLife(world: World, rules: Rules, p: Planet): SeedResult {
  if (p.life) return 'has_life';
  const host = findBody(world, p.hostId);
  const check = seedCheck(world, rules, p);
  if (!host || !check) return 'no_star';
  startLife(world, p, host, 'seeded');
  if (seedFits(check)) return 'ok';
  endLife(world, rules, p, 'hostile', check);
  return 'died';
}

export type BlessResult = 'ok' | 'no_civ' | 'cannot';

/** Bendecir: la civilización del planeta sube una etapa si tiene los elementos. */
export function blessPlanet(world: World, rules: Rules, p: Planet): BlessResult {
  const civ = findCiv(world, p.life?.civId);
  if (!civ) return 'no_civ';
  return advanceCiv(world, rules, civ, 'bless') ? 'ok' : 'cannot';
}

/** Maldecir: baja una etapa (sin pasar de la primera de las civilizaciones). */
export function cursePlanet(world: World, rules: Rules, p: Planet): BlessResult {
  const civ = findCiv(world, p.life?.civId);
  if (!civ) return 'no_civ';
  return regressCiv(world, rules, civ, 'curse') ? 'ok' : 'cannot';
}

/**
 * Pandemia (poder Plaga del mapa): pierde la mitad de sus sistemas (los últimos que reclamó) y su vida allí. Si solo tiene
 * uno, baja una etapa. Devuelve cuántos sistemas perdió, o null si no hay civilización.
 */
export function plaguePlanet(world: World, rules: Rules, p: Planet): number | null {
  const civ = findCiv(world, p.life?.civId);
  if (!civ) return null;
  const lost = plagueLoss(civ.systems.length, rules);
  const { host } = civPlace(world, civ);
  emit(world, {
    type: 'plague',
    civId: civ.id,
    name: civ.name,
    lost,
    x: host?.x,
    y: host?.y,
  });
  if (lost === 0) {
    regressCiv(world, rules, civ, 'pandemic');
    return 0;
  }
  for (const starId of civ.systems.slice(-lost)) loseSystem(world, rules, civ, starId, 'pandemic');
  return lost;
}

/** Planetas que cruzaría un rayo gamma desde (x, y) en la dirección (dx, dy). */
export function planetsInRay(
  world: World,
  rules: Rules,
  x: number,
  y: number,
  dx: number,
  dy: number,
): Planet[] {
  return world.planets.filter((p) => {
    const host = findBody(world, p.hostId);
    return host && rayReaches(x, y, dx, dy, host.x, host.y, rules);
  });
}

/** Estallido de rayos gamma (`grb_fired`): hace efecto al momento, también en pausa. */
export function fireGrb(world: World, rules: Rules, x: number, y: number, dx: number, dy: number) {
  const len = Math.hypot(dx, dy);
  if (len === 0) return false;
  emit(world, {
    type: 'grb_fired',
    x,
    y,
    dx: dx / len,
    dy: dy / len,
    length: rules.life.grb.lengthCells,
  });
  applyCatastrophes(world, rules);
  return true;
}

/**
 * Civilizaciones interestelares (las que ya reclaman sistemas) que desaparecerían si murieran
 * estos planetas.
 */
export function civsErasedBy(world: World, rules: Rules, planets: Planet[]): Civ[] {
  const from = stageIndex(rules.life.abilities.claim, rules);
  const doomed = new Set(planets.map((p) => p.id));
  return world.civs.filter(
    (c) => c.stage >= from && civPlanets(world, c).every((p) => doomed.has(p.id)),
  );
}
