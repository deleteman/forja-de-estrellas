// Estado de la vida de un planeta: qué es, cómo empieza (`life_started`) y cómo acaba
// (`life_ended`), y lo que cuenta la ficha. Lo usan el bucle de la vida (life.ts), la expansión
// y los poderes. Nada aquí dibuja.
import type { SeedCheck } from './lifePowers';
import { rules as baseRules, type Rules } from '../rules/config';
import { UNDER_ICE_TYPE, checkAdvance, stageAt, underIceCap, type LifeFacts } from '../rules/life';
import type { Flag } from '../rules/names';
import { personalityOf } from '../rules/civs';
import { isAliveStar, lifeInfo, shinesOnPlanets, type Body } from './bodies';
import { civPlanets, findCiv, killCiv, planetCivIds } from './civ';
import { planetClimate, planetName, rememberPlanet, type Planet } from './planets';
import { categoryOf } from './planetSize';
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
  /**
   * Pueblos del planeta en su superficie (fase 5): cada uno es de una civilización y tiene su
   * capital (casilla, o null: donde empezó la vida). Sin poner, hay uno solo: el de civId. Si
   * está, lleva también el de civId, que es la civilización que manda en el planeta.
   */
  peoples?: People[];
  /** Casilla de la superficie donde se puso a mano: desde ahí se extiende (fase 5). */
  tile?: number;
  /**
   * Llegaron huyendo (sim/exodus.ts): solo `share` de la gente desde el año `year`; se recupera
   * en life.exodus.recoverMy (menos ciudades mientras tanto).
   */
  survivors?: { share: number; year: number };
}

export interface People {
  civId: number;
  tile: number | null;
  since: number;
}

/** Lo que decide si un planeta puede tener vida, con su estrella tal como está ahora. */
export function lifeFacts(world: World, rules: Rules, p: Planet, host: Body): LifeFacts {
  // La enana blanca (y la nebulosa) siguen dando luz: la vida puede seguir o aparecer a su lado.
  const alive = shinesOnPlanets(host);
  const left = lightLeftYears(host, rules);
  return {
    planetType: p.type,
    temperate: planetClimate(p, host, rules).temperate,
    water: p.bars.water,
    elements: p.elements,
    starAlive: alive,
    starType: host.type,
    starLifeLeftYears: Math.max(0, left),
    starAge: host.age,
    distanceAU: p.distance,
    catastrophe: p.lastCatastrophe !== null && p.lastCatastrophe >= world.lifeCheckedYear,
  };
}

/**
 * Años de luz que le quedan a la estrella: lo que le queda de vida, o a una enana blanca lo que le
 * falta para enfriarse del todo. 0 si ya no da luz.
 */
export function lightLeftYears(host: Body, rules: Rules): number {
  if (host.phase === 'white_dwarf') {
    return Math.max(0, rules.remnants.whiteDwarfCooling.coolMy * 1e6 - host.phaseYears);
  }
  if (host.phase === 'nebula') return 0;
  if (!isAliveStar(host)) return 0;
  const info = lifeInfo(host, rules);
  return info.lifeYears == null ? Infinity : Math.max(0, info.lifeYears - host.age);
}

/** Aparece la vida (microbios) en un planeta. */
export function startLife(
  world: World,
  p: Planet,
  host: Body,
  origin = 'natural',
  fromId: number | null = null,
): void {
  p.life = { stage: 0, stageYears: 0, origin, civId: null, since: world.year };
  rememberPlanet(p, { year: world.year, kind: 'life', value: origin });
  emit(world, {
    type: 'life_started',
    id: p.id,
    hostId: host.id,
    hostType: host.type,
    hostPhase: host.phase,
    circumbinary: p.circumbinary === true,
    hostMass: host.mass,
    planetType: p.type,
    // Categoría de tamaño (Vida en una supertierra). El tamaño no depende de las leyes.
    planetSize: categoryOf(p, baseRules).id,
    // Tiene una luna grande (Mareas).
    bigMoon: world.moons.some((m) => m.hostPlanetId === p.id && m.moon?.big === true),
    origin,
    fromId,
    name: planetName(p),
    x: host.x,
    y: host.y,
  });
}

/** `civ_stage` sin civilización: la vida temprana llega a una etapa (microbios → compleja). */
export function emitEarlyStage(
  world: World,
  rules: Rules,
  p: Planet,
  host: Body,
  cause: string,
): void {
  const index = p.life!.stage;
  const stage = stageAt(index, rules);
  emit(world, {
    type: 'civ_stage',
    civId: null,
    id: p.id,
    hostId: host.id,
    stage: stage?.id,
    stageIndex: index,
    label: stage?.label,
    name: planetName(p),
    cause,
    unstuck: false,
    x: host.x,
    y: host.y,
  });
}

/** Se acaba la vida del planeta; si era el último planeta de su civilización, ella también. */
export function endLife(
  world: World,
  rules: Rules,
  p: Planet,
  cause: string,
  unfit?: SeedCheck,
): void {
  if (!p.life) return;
  const host = findBody(world, p.hostId);
  const civ = findCiv(world, p.life.civId);
  const others = planetCivIds(p)
    .filter((id) => id !== civ?.id)
    .map((id) => findCiv(world, id));
  const stage = stageAt(p.life.stage, rules)?.id;
  p.life = null;
  p.stableYears = 0;
  rememberPlanet(p, {
    year: world.year,
    kind: 'extinct',
    value: cause,
    cause,
    ...(unfit && { unfit }),
  });
  emit(world, {
    type: 'life_ended',
    id: p.id,
    hostId: p.hostId,
    cause,
    stage,
    civId: civ?.id ?? null,
    hostType: host?.type,
    name: planetName(p),
    x: host?.x,
    y: host?.y,
  });
  for (const c of [civ, ...others]) {
    if (c && world.civs.includes(c) && civPlanets(world, c).length === 0) {
      killCiv(world, rules, c, cause);
    }
  }
}

/** Lo que la ficha cuenta de la vida de un planeta (null: sin vida). */
export interface LifeStatus {
  stage: string;
  label: string;
  civName: string | null;
  /** Id y bandera de su civilización (para dibujarla y renombrarla). */
  civId: number | null;
  civFlag: Flag | null;
  /** Etiqueta de su personalidad («pacífica»...), o null. */
  civPersonality: string | null;
  /** Hacia qué personalidad la empujan sus linajes (hito 8), si se nota y no es la suya. */
  civLean?: string;
  /** Ya debería avanzar pero no puede. */
  stuck: boolean;
  /** Elementos que le faltan para la siguiente etapa. */
  missing: number[];
  needsStability: boolean;
  /** Sistemas que le faltan a su civilización para la siguiente etapa. */
  missingSystems: number;
  /** No pasa de aquí por dónde vive (bajo el hielo), con el motivo. */
  capped?: string;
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
      civId: civ.id,
      civFlag: civ.flag,
      civPersonality: personalityOf(civ.personality, rules).label,
      ...(civ.leanTop && civ.leanTop !== civ.personality
        ? { civLean: personalityOf(civ.leanTop, rules).label }
        : {}),
      stuck: civ.stuck,
      missing: civ.missing,
      needsStability: civ.needsStability,
      missingSystems: civ.missingSystems ?? 0,
    };
  }
  const adv = checkAdvance(index, p.life.stageYears, p.stableYears, p.elements, rules);
  // Bajo el hielo no se pasa de Vida compleja: la ficha lo dice en vez de esperar sin más.
  if (p.moon && p.type === UNDER_ICE_TYPE && index >= underIceCap(rules)) {
    return {
      stage: stage?.id ?? '',
      label: stage?.label ?? '',
      civName: null,
      civId: null,
      civFlag: null,
      civPersonality: null,
      stuck: true,
      missing: [],
      needsStability: false,
      missingSystems: 0,
      capped: 'bajo el hielo no hay Tribus',
    };
  }
  return {
    stage: stage?.id ?? '',
    label: stage?.label ?? '',
    civName: null,
    civId: null,
    civFlag: null,
    civPersonality: null,
    stuck: adv.ready && !adv.ok,
    missing: adv.ready ? adv.missing : [],
    needsStability: adv.ready && adv.needsStability,
    missingSystems: 0,
  };
}
