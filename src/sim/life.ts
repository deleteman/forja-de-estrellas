// La vida en los planetas (sección 7 del GDD): el contador de estabilidad, la aparición de la
// vida (`life_started`), sus primeras etapas (microbios, vida compleja) hasta que nace una
// civilización (civ.ts), las catástrofes que la reinician y su final (`life_ended`).
// Las reglas son puras y están en rules/life.ts; nada aquí dibuja.
import type { Rules } from '../rules/config';
import { flareChance } from '../rules/civs';
import {
  checkAdvance,
  lifeConditions,
  lifeIsDue,
  meetsAll,
  stabilityAfter,
  stageAt,
  stageIndex,
} from '../rules/life';
import { isAliveStar, type Body } from './bodies';
import { catastropheFor } from './catastrophes';
import { civPlanets, createCiv, findCiv, killCiv, updateCivs } from './civ';
import type { SimEvent } from './events';
import { updateExpansion } from './expansion';
import { endLife, lifeFacts, startLife } from './lifeState';
import { cometCarries, spreadLife } from './panspermia';
import { planetName, type Planet } from './planets';
import { nextRandom } from './rng';
import { emit, findBody, type World } from './state';

export {
  endLife,
  lifeFacts,
  lifeStatus,
  startLife,
  type LifeStatus,
  type PlanetLife,
} from './lifeState';

/** Microbios → vida compleja → (civFrom) nace la civilización. */
function advanceEarlyLife(world: World, rules: Rules, p: Planet, host: Body, years: number): void {
  const life = p.life!;
  life.stageYears += years;
  const adv = checkAdvance(life.stage, life.stageYears, p.stableYears, p.elements, rules);
  if (!adv.ok) return;
  const next = life.stage + 1;
  if (next === stageIndex(rules.life.civFrom, rules)) {
    createCiv(world, rules, p, host);
    return;
  }
  life.stage = next;
  life.stageYears = 0;
  const stage = stageAt(next, rules);
  emit(world, {
    type: 'civ_stage',
    civId: null,
    id: p.id,
    hostId: host.id,
    stage: stage?.id,
    stageIndex: next,
    label: stage?.label,
    name: planetName(p),
    cause: 'time',
    unstuck: false,
    x: host.x,
    y: host.y,
  });
}

/** Una comprobación de un planeta: contador de estabilidad, aparición o avance de la vida. */
function checkPlanet(world: World, rules: Rules, p: Planet, years: number): void {
  const host = findBody(world, p.hostId);
  if (!host) return;
  const facts = lifeFacts(world, rules, p, host);
  p.stableYears = stabilityAfter(p.stableYears, meetsAll(facts, rules), years);
  if (!p.life) {
    if (rules.laws.lifeEase > 0 && lifeIsDue(p.stableYears, rules, p.circumbinary)) startLife(world, p, host);
    return;
  }
  // La vida que ya existe muere si su estrella muere o el planeta deja de ser habitable.
  if (!facts.starAlive) {
    endLife(world, rules, p, 'star_died');
    return;
  }
  if (!lifeConditions(facts, rules).habitable) {
    endLife(world, rules, p, 'climate');
    return;
  }
  rollFlare(world, rules, p, host, years);
  if (p.life?.civId === null && rules.laws.lifeEase > 0) {
    advanceEarlyLife(world, rules, p, host, years);
  }
}

/**
 * Fogonazos: solo se tiran los dados cuando hay vida al alcance de una estrella que los tiene
 * (así el diario no se llena de fogonazos que no hacen nada). El daño lo hace la catástrofe.
 */
function rollFlare(world: World, rules: Rules, p: Planet, host: Body, years: number): void {
  if (!rules.life.flareStarTypes.includes(host.type) || !isAliveStar(host)) return;
  if (p.distance > rules.stars.flare.radiusAU) return;
  if (nextRandom(world.rng) >= flareChance(years, rules)) return;
  emit(world, {
    type: 'flare',
    id: host.id,
    radiusAU: rules.stars.flare.radiusAU,
    name: planetName(p),
    x: host.x,
    y: host.y,
  });
}

/** Eventos de planetas que desaparecen, y la causa con la que se acaba su vida. */
const LOST_PLANET: Record<string, string> = {
  planet_destroyed: 'planet_destroyed',
  planet_ejected: 'planet_ejected',
};

/**
 * Un planeta con vida ha desaparecido (destruido o expulsado): su vida se acaba con él, y su
 * civilización si era su último planeta.
 */
function planetLost(world: World, rules: Rules, e: SimEvent, cause: string): void {
  const index = typeof e.lifeStageIndex === 'number' ? e.lifeStageIndex : 0;
  const civ = findCiv(world, typeof e.civId === 'number' ? e.civId : null);
  emit(world, {
    type: 'life_ended',
    id: e.id,
    hostId: e.hostId,
    cause,
    stage: stageAt(index, rules)?.id,
    civId: civ?.id ?? null,
    hostType: findBody(world, Number(e.hostId))?.type,
    name: e.name,
    x: e.x,
    y: e.y,
  });
  if (civ && civPlanets(world, civ).length === 0) killCiv(world, rules, civ, cause);
}

/** Una catástrofe alcanza a un planeta: reinicia su estabilidad y quizá acaba con su vida. */
function strike(world: World, rules: Rules, e: SimEvent, p: Planet, cause: string): void {
  p.lastCatastrophe = e.year;
  if (!p.life) return;
  const civ = findCiv(world, p.life.civId);
  if (civ) civ.stableYears = 0;
  const kind = catastropheFor(e, rules)!;
  const outcome = kind.outcome(p.life.stage, civ?.stage ?? null, rules);
  if (outcome === 'kill') {
    endLife(world, rules, p, cause);
  } else if (outcome === 'survive') {
    const host = findBody(world, p.hostId);
    emit(world, {
      type: 'life_survived',
      id: p.id,
      civId: civ?.id ?? null,
      cause,
      stage: stageAt(p.life.stage, rules)?.id,
      name: civ?.name ?? planetName(p),
      x: host?.x,
      y: host?.y,
    });
  }
}

/**
 * Mira los eventos nuevos del diario y aplica las catástrofes a los planetas que alcanzan.
 * Lo llama cada paso y también los poderes (para que hagan efecto aunque el tiempo esté parado).
 */
export function applyCatastrophes(world: World, rules: Rules): void {
  const fresh: SimEvent[] = [];
  for (let i = world.journal.length - 1; i >= 0; i--) {
    const e = world.journal[i]!;
    if (typeof e.seq !== 'number' || e.seq <= world.lifeSeq) break;
    fresh.push(e);
  }
  if (fresh.length === 0) return;
  world.lifeSeq = fresh[0]!.seq as number;
  for (const e of fresh.reverse()) {
    if (e.type === 'comet_hit') cometCarries(world, rules, e);
    if (LOST_PLANET[e.type] && e.hasLife) {
      // La causa del final es la del planeta si la trae (supernova, agujero negro...).
      planetLost(world, rules, e, typeof e.cause === 'string' ? e.cause : LOST_PLANET[e.type]!);
    }
    const kind = catastropheFor(e, rules);
    if (!kind) continue;
    for (const p of world.planets) {
      const host = findBody(world, p.hostId);
      if (host && kind.reaches(e, p, host, rules)) strike(world, rules, e, p, kind.id);
    }
  }
}

/**
 * Cada paso: se apuntan las catástrofes. Cada checkYears años: condiciones, estabilidad, etapas
 * y civilizaciones.
 */
export function updateLife(world: World, rules: Rules, years: number): void {
  applyCatastrophes(world, rules);
  world.lifeClock += years;
  if (world.lifeClock < rules.life.checkYears) return;
  const dt = world.lifeClock;
  world.lifeClock = 0;
  for (const p of [...world.planets]) checkPlanet(world, rules, p, dt);
  spreadLife(world, rules, dt);
  updateCivs(world, rules, dt);
  updateExpansion(world, rules, dt);
  applyCatastrophes(world, rules);
  world.lifeCheckedYear = world.year;
}
