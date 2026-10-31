// La vida en los planetas (sección 7 del GDD): el contador de estabilidad, la aparición de la
// vida (`life_started`), sus primeras etapas (microbios, vida compleja) hasta que nace una
// civilización (civ.ts), las catástrofes que la reinician y su final (`life_ended`).
// Las reglas son puras y están en rules/life.ts; nada aquí dibuja.
import type { Rules } from '../rules/config';
import {
  checkAdvance,
  lifeConditions,
  lifeIsDue,
  meetsAll,
  stabilityAfter,
  stageAt,
  stageIndex,
  type LifeFacts,
} from '../rules/life';
import { isAliveStar, lifeInfo, type Body } from './bodies';
import { catastropheFor } from './catastrophes';
import { civPlanets, createCiv, findCiv, killCiv, updateCivs } from './civ';
import type { SimEvent } from './events';
import { planetClimate, planetName, rememberPlanet, type Planet } from './planets';
import { emit, findBody, type World } from './state';

/** Vida de un planeta. Desde civFrom, la etapa la lleva su civilización. */
export interface PlanetLife {
  /** Índice en rules.life.stages. */
  stage: number;
  stageYears: number;
  /** Cómo llegó: «natural», «seeded» (Sembrar vida), «panspermia»... */
  origin: string;
  civId: number | null;
  since: number;
}

/** Lo que decide si un planeta puede tener vida, con su estrella tal como está ahora. */
export function lifeFacts(world: World, rules: Rules, p: Planet, host: Body): LifeFacts {
  const alive = isAliveStar(host);
  const info = alive ? lifeInfo(host, rules) : null;
  const left = info?.lifeYears == null ? (alive ? Infinity : 0) : info.lifeYears - host.age;
  return {
    planetType: p.type,
    temperate: planetClimate(p, host, rules).temperate,
    water: p.bars.water,
    elements: p.elements,
    starAlive: alive,
    starType: host.type,
    starLifeLeftYears: Math.max(0, left),
    distanceAU: p.distance,
    catastrophe: p.lastCatastrophe !== null && p.lastCatastrophe >= world.lifeCheckedYear,
  };
}

/** Aparece la vida (microbios) en un planeta. */
export function startLife(world: World, p: Planet, host: Body, origin = 'natural'): void {
  p.life = { stage: 0, stageYears: 0, origin, civId: null, since: world.year };
  rememberPlanet(p, { year: world.year, kind: 'life', value: origin });
  emit(world, {
    type: 'life_started',
    id: p.id,
    hostId: host.id,
    hostType: host.type,
    hostMass: host.mass,
    planetType: p.type,
    origin,
    name: planetName(p),
    x: host.x,
    y: host.y,
  });
}

/** Se acaba la vida del planeta; si era el último planeta de su civilización, ella también. */
export function endLife(world: World, rules: Rules, p: Planet, cause: string): void {
  if (!p.life) return;
  const host = findBody(world, p.hostId);
  const civ = findCiv(world, p.life.civId);
  const stage = stageAt(p.life.stage, rules)?.id;
  p.life = null;
  p.stableYears = 0;
  rememberPlanet(p, { year: world.year, kind: 'extinct', value: cause });
  emit(world, {
    type: 'life_ended',
    id: p.id,
    hostId: p.hostId,
    cause,
    stage,
    civId: civ?.id ?? null,
    name: planetName(p),
    x: host?.x,
    y: host?.y,
  });
  if (civ && civPlanets(world, civ).length === 0) killCiv(world, rules, civ, cause);
}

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
    if (rules.laws.lifeEase > 0 && lifeIsDue(p.stableYears, rules)) startLife(world, p, host);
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
  if (p.life.civId === null && rules.laws.lifeEase > 0) {
    advanceEarlyLife(world, rules, p, host, years);
  }
}

/** Mira los eventos nuevos del diario y apunta en cada planeta las catástrofes que le alcanzan. */
function scanCatastrophes(world: World, rules: Rules): void {
  const fresh: SimEvent[] = [];
  for (let i = world.journal.length - 1; i >= 0; i--) {
    const e = world.journal[i]!;
    if (typeof e.seq !== 'number' || e.seq <= world.lifeSeq) break;
    fresh.push(e);
  }
  if (fresh.length === 0) return;
  world.lifeSeq = fresh[0]!.seq as number;
  for (const e of fresh.reverse()) {
    const kind = catastropheFor(e, rules);
    if (!kind) continue;
    for (const p of world.planets) {
      const host = findBody(world, p.hostId);
      if (host && kind.reaches(e, p, host, rules)) p.lastCatastrophe = e.year;
    }
  }
}

/**
 * Cada paso: se apuntan las catástrofes. Cada checkYears años: condiciones, estabilidad, etapas
 * y civilizaciones.
 */
export function updateLife(world: World, rules: Rules, years: number): void {
  scanCatastrophes(world, rules);
  world.lifeClock += years;
  if (world.lifeClock < rules.life.checkYears) return;
  const dt = world.lifeClock;
  world.lifeClock = 0;
  for (const p of [...world.planets]) checkPlanet(world, rules, p, dt);
  updateCivs(world, rules, dt);
  world.lifeCheckedYear = world.year;
}

/** Lo que la ficha cuenta de la vida de un planeta (null: sin vida). */
export interface LifeStatus {
  stage: string;
  label: string;
  civName: string | null;
  /** Ya debería avanzar pero no puede. */
  stuck: boolean;
  /** Elementos que le faltan para la siguiente etapa. */
  missing: number[];
  needsStability: boolean;
}

export function lifeStatus(world: World, rules: Rules, p: Planet): LifeStatus | null {
  if (!p.life) return null;
  const civ = findCiv(world, p.life.civId);
  const index = civ?.stage ?? p.life.stage;
  const stage = stageAt(index, rules);
  if (civ) {
    return {
      stage: stage?.id ?? '',
      label: stage?.label ?? '',
      civName: civ.name,
      stuck: civ.stuck,
      missing: civ.missing,
      needsStability: civ.needsStability,
    };
  }
  const adv = checkAdvance(index, p.life.stageYears, p.stableYears, p.elements, rules);
  return {
    stage: stage?.id ?? '',
    label: stage?.label ?? '',
    civName: null,
    stuck: adv.ready && !adv.ok,
    missing: adv.ready ? adv.missing : [],
    needsStability: adv.ready && adv.needsStability,
  };
}
