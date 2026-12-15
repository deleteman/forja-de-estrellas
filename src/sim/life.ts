// La vida en los planetas (sección 7 del GDD): el contador de estabilidad, la aparición de la
// vida (`life_started`), sus primeras etapas (microbios, vida compleja) hasta que nace una
// civilización (civ.ts), las catástrofes que la reinician y su final (`life_ended`).
// Las reglas son puras y están en rules/life.ts; nada aquí dibuja.
import type { Rules } from '../rules/config';
import { flareChance, hasAbility } from '../rules/civs';
import { hashSeed, seededRandom } from '../rules/names';
import { scorching } from '../rules/exodus';
import { raceOf, raceTolerates } from '../rules/races';
import {
  checkAdvance,
  flareActivity,
  lifeConditions,
  lifeIsDue,
  missingElements,
  meetsAll,
  stabilityAfter,
  stageAt,
  stageIndex,
} from '../rules/life';
import { displayName, isAliveStar, type Body } from './bodies';
import { catastropheFor } from './catastrophes';
import { civPlanets, createCiv, findCiv, killCiv, updateCivs } from './civ';
import type { SimEvent } from './events';
import { updateExodus } from './exodus';
import { updateTerraform } from './terraform';
import { updateExpansion } from './expansion';
import { emitEarlyStage, endLife, lifeFacts, startLife } from './lifeState';
import { cometCarries, spreadLife } from './panspermia';
import { lifePace } from '../rules/moons';
import {
  inFallout,
  lifeBodies,
  planetClimate,
  planetName,
  rememberPlanet,
  type Planet,
} from './planets';
import { samplePopulations } from './population';
import { updateClimate } from './climate';
import { checkMoons, shieldMoons } from './moonLife';
import { inBombardment } from './natural/common';
import { updateSizes } from './planetSize';
import { updateSecession } from './secession';
import { updateGalactic } from './galactic/registry';
import { nextRandom } from './rng';
import { bornTogether } from './sharedPlanets';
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
    if (createCiv(world, rules, p, host)) bornTogether(world, rules, p, host);
    return;
  }
  life.stage = next;
  life.stageYears = 0;
  emitEarlyStage(world, rules, p, host, 'time');
}

/** ¿Sigue radiactivo? Si la radiación ya se ha disipado, lo apunta y lo quita. */
function falloutCheck(world: World, p: Planet): boolean {
  if (p.fallout === undefined) return false;
  if (inFallout(world, p)) return true;
  p.fallout = undefined;
  rememberPlanet(p, { year: world.year, kind: 'fallout_end' });
  const host = findBody(world, p.hostId);
  emit(world, { type: 'fallout_ended', id: p.id, hostId: p.hostId, x: host?.x, y: host?.y });
  return false;
}

/**
 * Una comprobación de un planeta (o luna templada): contador de estabilidad, aparición o avance de
 * la vida. `pace` > 1 si una luna grande la acelera con sus mareas (`lifePace`).
 */
function checkPlanet(world: World, rules: Rules, p: Planet, years: number, pace = 1): void {
  const host = findBody(world, p.hostId);
  if (!host) return;
  const facts = lifeFacts(world, rules, p, host);
  p.stableYears = stabilityAfter(p.stableYears, meetsAll(facts, rules), years * pace);
  const radioactive = falloutCheck(world, p);
  if (radioactive) p.stableYears = 0;
  // Durante el bombardeo temprano la vida no puede empezar (el contador no arranca).
  if (!p.life && inBombardment(world, p)) p.stableYears = 0;
  if (!p.life) {
    if (rules.laws.lifeEase > 0 && lifeIsDue(p.stableYears, rules, p.circumbinary))
      startLife(world, p, host);
    return;
  }
  // La vida que ya existe muere si su estrella muere o el planeta deja de ser habitable.
  if (!facts.starAlive) {
    endLife(world, rules, p, 'star_died');
    return;
  }
  // Una civilización que ya coloniza vive en cúpulas: el clima no la mata (sí la estrella), salvo
  // que el planeta abrase (life.exodus.domeMaxK: una gigante roja demasiado cerca).
  const civ = findCiv(world, p.life.civId);
  const { tempK } = planetClimate(p, host, rules);
  const canDome = !!civ && hasAbility(civ.stage, 'surviveClimate', rules);
  const domed = canDome && !scorching(tempK, rules);
  // Una raza en su clima (data/races.json) aguanta aunque el planeta deje de ser templado.
  const atHome = !!civ && raceTolerates(raceOf(civ.race), tempK);
  const felt = atHome ? { ...facts, temperate: true } : facts;
  if (!domed && !lifeConditions(felt, rules).habitable) {
    endLife(world, rules, p, canDome ? 'scorched' : 'climate');
    return;
  }
  if (p.life?.civId === null && rules.laws.lifeEase > 0 && !radioactive) {
    advanceEarlyLife(world, rules, p, host, years * pace);
  }
}

/** Los planetas con una luna grande (sus mareas aceleran la vida), mirados una vez por comprobación. */
function bigMoonHosts(world: World): Set<number> {
  const out = new Set<number>();
  for (const m of world.moons)
    if (m.moon?.big && m.hostPlanetId !== undefined) out.add(m.hostPlanetId);
  return out;
}

/**
 * Fogonazos: cada estrella que los tiene tira los dados en cada comprobación, haya vida o no
 * (se ven igual; no van al diario). Cada vez menos según envejece (flareActivity). Usan un azar
 * propio, de la semilla de la partida, la estrella y la comprobación: no mueven el del mundo.
 * El daño lo hace la catástrofe `flare` al leer el evento.
 */
function rollFlares(world: World, rules: Rules, years: number): void {
  const step = Math.floor(world.year / Math.max(1, rules.life.checkYears));
  for (const b of world.bodies) {
    if (!rules.life.flareStarTypes.includes(b.type) || !isAliveStar(b)) continue;
    const chance = flareChance(years, rules, flareActivity(b.age, rules));
    if (seededRandom(hashSeed(world.mapSeed, b.id, step))() >= chance) continue;
    emit(world, {
      type: 'flare',
      id: b.id,
      radiusAU: rules.stars.flare.radiusAU,
      name: displayName(b),
      x: b.x,
      y: b.y,
    });
  }
}

/** Eventos de planetas que desaparecen, y la causa con la que se acaba su vida. */
const LOST_PLANET: Record<string, string> = {
  planet_destroyed: 'planet_destroyed',
  planet_ejected: 'planet_ejected',
  // Las lunas de un planeta que ya no está (sim/moons.ts).
  moon_lost: 'moon_lost',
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
  const kind = catastropheFor(e, rules)!;
  // Una supernova o un rayo gamma dejan la superficie marrón y sin plantas un tiempo.
  const d = rules.surface.disasters;
  if (d.scorchKinds.includes(kind.id)) p.scorchedUntil = world.year + d.scorchMy * 1e6;
  if (!p.life) return;
  const civ = findCiv(world, p.life.civId);
  if (civ) civ.stableYears = 0;
  const outcome = kind.outcome(p.life.stage, civ?.stage ?? null, rules, () =>
    nextRandom(world.rng),
  );
  const host = findBody(world, p.hostId);
  // A una civilización le ha llegado (logros: «Bajo el fogonazo»).
  if (civ)
    emit(world, { type: 'civ_struck', id: p.id, civId: civ.id, cause, outcome, name: civ.name });
  if (outcome === 'kill') {
    endLife(world, rules, p, cause);
    return;
  }
  if ((outcome === 'mutate_up' || outcome === 'mutate_down') && host) {
    if (mutate(world, rules, p, host, outcome === 'mutate_up' ? 1 : -1, cause)) return;
  }
  if (outcome === 'survive' || outcome === 'mutate_up' || outcome === 'mutate_down') {
    rememberPlanet(p, { year: world.year, kind: 'survived', cause });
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
 * Mutaciones (de un fogonazo): la vida que aún no es civilización avanza o retrocede una etapa.
 * Avanzar no se salta los elementos de la etapa siguiente; de la primera no se retrocede. Si no
 * puede, devuelve false (y la vida simplemente resiste). Avanzar a civFrom hace nacer la
 * civilización. Queda en la historia del planeta y en el diario (`life_mutated`).
 */
function mutate(
  world: World,
  rules: Rules,
  p: Planet,
  host: Body,
  dir: 1 | -1,
  cause: string,
): boolean {
  const life = p.life!;
  const next = life.stage + dir;
  if (next < 0 || !stageAt(next, rules)) return false;
  if (dir > 0 && missingElements(stageAt(next, rules)!.requires, p.elements).length > 0) {
    return false;
  }
  const from = life.stage;
  rememberPlanet(p, {
    year: world.year,
    kind: 'mutation',
    value: stageAt(next, rules)?.label,
    from: dir > 0 ? 'up' : 'down',
    cause,
  });
  emit(world, {
    type: 'life_mutated',
    id: p.id,
    hostId: host.id,
    cause,
    up: dir > 0,
    fromStage: stageAt(from, rules)?.id,
    stage: stageAt(next, rules)?.id,
    stageIndex: next,
    name: planetName(p),
    x: host.x,
    y: host.y,
  });
  if (dir > 0 && next === stageIndex(rules.life.civFrom, rules)) {
    if (createCiv(world, rules, p, host)) bornTogether(world, rules, p, host);
    return true;
  }
  life.stage = next;
  life.stageYears = 0;
  if (dir > 0) emitEarlyStage(world, rules, p, host, 'mutation');
  return true;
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
    for (const p of lifeBodies(world)) {
      const host = findBody(world, p.hostId);
      if (host && kind.reaches(e, p, host, rules)) strike(world, rules, e, p, kind.id);
    }
    shieldMoons(world, rules, e, kind);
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
  updateExodus(world, rules);
  updateSizes(world, rules, dt);
  const tides = bigMoonHosts(world);
  for (const p of [...lifeBodies(world)]) {
    checkPlanet(world, rules, p, dt, lifePace(tides.has(p.id)));
  }
  checkMoons(world, rules, dt);
  rollFlares(world, rules, dt);
  spreadLife(world, rules, dt);
  updateCivs(world, rules, dt);
  updateExpansion(world, rules, dt);
  updateTerraform(world, rules, dt);
  updateSecession(world, rules, dt);
  updateGalactic(world, rules, dt);
  updateClimate(world, rules, dt);
  applyCatastrophes(world, rules);
  samplePopulations(world, rules);
  world.lifeCheckedYear = world.year;
}
