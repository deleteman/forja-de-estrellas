// Máquina de estados de las civilizaciones (sección 7 del GDD). Los estados son las etapas de
// rules.json (`life.stages`) a partir de `civFrom` (Tribus); las transiciones son:
//
//   etapa N ──(pasó su duración y tiene los elementos de N+1)──▶ etapa N+1     (civ_stage)
//   etapa N ──(le falta algo)──▶ atascada en N (la ficha dice qué falta)
//   etapa N ──(colapso interno, collapseChance cada collapseEveryMy)──▶ etapa N−1   (collapse)
//   al entrar en una etapa con selfDestruct ──(atomSelfDestruct, una vez)──▶ desaparece (civ_died)
//
// En las etapas con laboratorio fabrica elementos sintéticos (lab_element). Nada aquí dibuja.
import { civBias } from '../rules/civs';
import { pickRace } from '../rules/races';
import type { Rules } from '../rules/config';
import { elementByZ } from '../rules/elements';
import { NAMES, hashSeed, makeFlag, makeName, seededRandom, type Flag } from '../rules/names';
import {
  checkAdvance,
  lifeYears,
  maxStageIndex,
  nextLabElement,
  requirementMet,
  stageAt,
  stageIndex,
} from '../rules/life';
import { displayName, type Body } from './bodies';
import { nuclearWar } from './nuclear';
import { categoryOf } from './planetSize';
import {
  findPlanet,
  lifeBodies,
  planetClimate,
  planetName,
  rememberPlanet,
  type Planet,
} from './planets';
import { nextRandom, randomRange } from './rng';
import { emit, findBody, type World } from './state';

export interface Civ {
  id: number;
  name: string;
  /** Planeta donde nació. */
  homeId: number;
  /** Índice en rules.life.stages. */
  stage: number;
  /** Años en la etapa actual. */
  stageYears: number;
  /** Años sin colapsos ni catástrofes (la etapa Interestelar pide stableMy). */
  stableYears: number;
  /** Ya pasó el tiempo de su etapa pero no puede avanzar. */
  stuck: boolean;
  /** Elementos que le faltan para la siguiente etapa. */
  missing: number[];
  /** Le falta tiempo de estabilidad para la siguiente etapa. */
  needsStability: boolean;
  /** Sistemas que le faltan para la siguiente etapa (la Galáctica pide minSystems). */
  missingSystems?: number;
  /** Años desde que probó sus habilidades galácticas (sim/galactic/). */
  galacticYears?: number;
  /** Años acumulados para la próxima tirada de colapso. */
  collapseYears: number;
  /** Años desde el último elemento de laboratorio y años que tardará el siguiente (0: sin fecha). */
  labYears: number;
  labDue: number;
  /** Ya pasó la tirada de autodestrucción. */
  selfDestructDone: boolean;
  bornYear: number;
  /** Estrellas de los sistemas que tiene (la natal primero). */
  systems: number[];
  /** Color de su bandera, anillos y rutas (índice en la paleta del dibujo). */
  color: number;
  /** Civilizaciones vecinas que ya ha detectado, y con cuáles está aliada. */
  met: number[];
  allies: number[];
  /** Años acumulados para la próxima colonia y el próximo sistema reclamado. */
  colonyYears: number;
  claimYears: number;
  /** Bandera: dibujo y dos colores de la paleta de data/names.json. */
  flag: Flag;
  /** Personalidad (id de rules.life.personalities): pacífica, expansiva, científica... */
  personality: string;
  /**
   * Lo que la empujan los rasgos de sus linajes hacia cada personalidad (hito 8, derivado de
   * world.notables en sim/people/lineageUpdate.ts; sin él, nada) y hacia cuál más (`leanTop`,
   * para contarlo en el diario cuando cambia).
   */
  lean?: Record<string, number>;
  leanTop?: string;
  /** Raza (id de data/races.json) y semilla de los rasgos de su retrato. */
  race: string;
  look: number;
}

export function findCiv(world: World, id: number | null | undefined): Civ | undefined {
  return id == null ? undefined : world.civs.find((c) => c.id === id);
}

/** Civilizaciones que viven en el planeta: la que manda primero y luego las de otros pueblos. */
export function planetCivIds(p: Planet): number[] {
  if (!p.life) return [];
  const ids = p.life.civId !== null ? [p.life.civId] : [];
  for (const pp of p.life.peoples ?? []) if (!ids.includes(pp.civId)) ids.push(pp.civId);
  return ids;
}

/** Planetas donde vive la civilización (también como un pueblo más de un planeta ajeno). */
export function civPlanets(world: World, civ: Civ): Planet[] {
  return lifeBodies(world).filter((p) => planetCivIds(p).includes(civ.id));
}

/**
 * La civilización deja el planeta. Con `heir` (quien la vence, o la parte que se independiza con
 * `how` = seceded), sus pueblos pasan a ella y sus ciudades cambian de color; sin ella, se van. Si mandaba, manda la siguiente. Devuelve si queda
 * alguna civilización en el planeta.
 */
export function leavePlanet(
  world: World,
  p: Planet,
  civId: number,
  heir?: Civ,
  how: 'conquered' | 'seceded' = 'conquered',
): boolean {
  const life = p.life;
  if (!life) return false;
  if (heir) {
    const loser = findCiv(world, civId);
    rememberPlanet(p, { year: world.year, kind: how, value: heir.name, from: loser?.name });
  }
  if (life.peoples) {
    life.peoples = heir
      ? life.peoples.map((pp) => (pp.civId === civId ? { ...pp, civId: heir.id } : pp))
      : life.peoples.filter((pp) => pp.civId !== civId);
  }
  if (life.civId === civId) {
    const next =
      heir ??
      findCiv(
        world,
        planetCivIds(p).find((id) => id !== civId),
      );
    life.civId = next?.id ?? null;
    if (next) {
      life.stage = next.stage;
      life.stageYears = 0;
    }
  }
  return planetCivIds(p).length > 0;
}

/** Elementos a mano: los de todos sus planetas. */
export function civElements(world: World, civ: Civ): number[] {
  const set = new Set<number>();
  for (const p of civPlanets(world, civ)) for (const z of p.elements) set.add(z);
  return [...set].sort((a, b) => a - b);
}

/** Planeta natal (o el primero que le quede) y su estrella, para situar sus eventos. */
export function civPlace(world: World, civ: Civ): { planet?: Planet; host?: Body } {
  const planet = findPlanet(world, civ.homeId) ?? civPlanets(world, civ)[0];
  return { planet, host: planet ? findBody(world, planet.hostId) : undefined };
}

export function stageLabel(index: number, rules: Rules): string {
  return stageAt(index, rules)?.label ?? '';
}

/**
 * Un pueblo más en el planeta. La primera vez se apunta también el de la que manda (sin casilla:
 * su capital sigue donde estaba).
 */
export function addPeople(world: World, p: Planet, civId: number, tile: number | null): void {
  const life = p.life;
  if (!life) return;
  if (!life.peoples) {
    life.peoples =
      life.civId !== null && life.civId !== civId
        ? [{ civId: life.civId, tile: null, since: life.since }]
        : [];
  }
  life.peoples.push({ civId, tile, since: world.year });
}

/**
 * Nace una civilización en un planeta con vida (al llegar a la etapa civFrom). Con `join`, nace
 * junto a la que ya manda en el planeta, como un pueblo más con capital en `join.tile` (o donde
 * toque, si es null); la que manda sigue mandando.
 */
export function createCiv(
  world: World,
  rules: Rules,
  planet: Planet,
  host: Body,
  join?: { tile: number | null },
  opts: { personality?: string; placed?: boolean } = {},
): Civ | null {
  if (!planet.life) return null;
  const civ = newCiv(world, rules, planet, host, opts.personality);
  if (join && planet.life.civId !== null) {
    addPeople(world, planet, civ.id, join.tile);
  } else {
    planet.life.civId = civ.id;
    planet.life.stage = civ.stage;
    planet.life.stageYears = 0;
  }
  rememberPlanet(planet, { year: world.year, kind: 'civ', value: civ.name });
  // Vecinos: otra civilización ya vive en este mismo sistema.
  const neighbors = world.civs.some(
    (c) => c.id !== civ.id && civPlanets(world, c).some((p) => p.hostId === host.id),
  );
  emit(world, {
    type: 'civ_born',
    id: civ.id,
    planetId: planet.id,
    hostId: host.id,
    name: civ.name,
    planet: planetName(planet),
    // Tipo del planeta natal (Pandora: la luna templada de un gigante).
    planetType: planet.type,
    star: displayName(host),
    neighbors,
    personality: civ.personality,
    race: civ.race,
    // Fundada a mano con el pincel Tribu, y en un planeta al que el jugador le hizo la tierra.
    placed: !!opts.placed,
    builtLand: !!planet.builtLand,
    x: host.x,
    y: host.y,
  });
  emitStage(world, rules, civ, 'time', false);
  return civ;
}

/**
 * Fábrica de la ficha de una civilización nueva con natal en `planet` (nombre, bandera,
 * personalidad, raza y retrato con un azar propio), ya en `world.civs`. No toca el planeta ni
 * emite nada: eso lo hace quien la crea (createCiv, la secesión).
 */
export function newCiv(
  world: World,
  rules: Rules,
  planet: Planet,
  host: Body,
  personality?: string,
): Civ {
  const civ: Civ = {
    id: world.nextCivId++,
    name: '',
    homeId: planet.id,
    stage: stageIndex(rules.life.civFrom, rules),
    stageYears: 0,
    stableYears: 0,
    stuck: false,
    missing: [],
    needsStability: false,
    collapseYears: 0,
    labYears: 0,
    labDue: 0,
    selfDestructDone: false,
    bornYear: world.year,
    systems: [host.id],
    color: 0,
    met: [],
    allies: [],
    colonyYears: 0,
    claimYears: 0,
    flag: { pattern: 0, colors: [0, 1] },
    personality: '',
    race: '',
    look: 0,
  };
  civ.color = civ.id - 1;
  // Nombre, bandera y nombre del planeta natal con un azar propio (no mueve el del mundo).
  const rnd = seededRandom(hashSeed(world.rng.seed, civ.id, planet.id, world.year));
  civ.name = makeName(NAMES.civ, rnd);
  civ.flag = makeFlag(rnd, NAMES.palette.length, civ.color);
  if (!planet.name) planet.name = makeName(NAMES.planet, rnd);
  const kinds = rules.life.personalities;
  civ.personality = kinds[Math.floor(rnd() * kinds.length) % kinds.length]?.id ?? '';
  // Elegida a mano (pincel Tribu): la tirada se hace igual, para no cambiar lo que sigue.
  if (personality && kinds.some((k) => k.id === personality)) civ.personality = personality;
  // La raza, inclinada por el planeta donde nace; y la semilla de su retrato.
  civ.race = pickRace(rnd(), planet.type, planetClimate(planet, host, rules).tempK).id;
  civ.look = Math.floor(rnd() * 0x7fffffff);
  world.civs.push(civ);
  return civ;
}

function emitStage(
  world: World,
  rules: Rules,
  civ: Civ,
  cause: string,
  unstuck: boolean,
  up = true,
): void {
  const { planet, host } = civPlace(world, civ);
  const stage = stageAt(civ.stage, rules);
  emit(world, {
    type: 'civ_stage',
    civId: civ.id,
    id: planet?.id,
    hostId: host?.id,
    stage: stage?.id,
    stageIndex: civ.stage,
    // Tamaño de su planeta natal (la trampa de la supertierra: logro Trampa de gravedad).
    homeSize: homeSize(world, rules, civ),
    label: stage?.label,
    name: civ.name,
    cause,
    unstuck,
    // Sube (true) o baja: entrar en Industrial subiendo calienta el planeta (sim/climate.ts).
    up,
    x: host?.x,
    y: host?.y,
  });
}

/** Cambia de etapa (sus planetas la comparten) y lo apunta en el diario. */
function setStage(
  world: World,
  rules: Rules,
  civ: Civ,
  index: number,
  cause: string,
  unstuck = false,
): void {
  const up = index > civ.stage;
  civ.stage = index;
  civ.stageYears = 0;
  civ.stuck = false;
  civ.missing = [];
  civ.needsStability = false;
  civ.missingSystems = 0;
  civ.labYears = 0;
  civ.labDue = 0;
  for (const p of civPlanets(world, civ)) {
    p.life!.stage = index;
    p.life!.stageYears = 0;
    rememberPlanet(p, {
      year: world.year,
      kind: 'civ_stage',
      value: stageLabel(index, rules),
      from: up ? 'up' : 'down',
      cause,
    });
  }
  emitStage(world, rules, civ, cause, unstuck, up);
  if (up && stageAt(index, rules)?.selfDestruct && !civ.selfDestructDone) {
    civ.selfDestructDone = true;
    if (nextRandom(world.rng) < rules.life.atomSelfDestruct) nuclearWar(world, rules, civ);
  }
}

/**
 * La civilización desaparece: sus planetas conservan la vida compleja (la etapa anterior a
 * civFrom), que puede volver a intentarlo.
 */
export function killCiv(world: World, rules: Rules, civ: Civ, cause: string): void {
  const { host } = civPlace(world, civ);
  const fallback = Math.max(0, stageIndex(rules.life.civFrom, rules) - 1);
  for (const p of civPlanets(world, civ)) {
    rememberPlanet(p, { year: world.year, kind: 'civ_end', value: civ.name, cause });
    // Si comparte el planeta con otras, ellas se quedan (y manda la siguiente).
    if (planetCivIds(p).length > 1) {
      leavePlanet(world, p, civ.id);
      continue;
    }
    p.life!.peoples = undefined;
    // Las colonias no tenían vida propia: se quedan vacías.
    if (p.life!.origin === 'colony') {
      p.life = null;
      p.stableYears = 0;
      continue;
    }
    p.life!.civId = null;
    p.life!.stage = fallback;
    p.life!.stageYears = 0;
  }
  world.civs = world.civs.filter((c) => c.id !== civ.id);
  for (const other of world.civs) {
    other.met = other.met.filter((id) => id !== civ.id);
    other.allies = other.allies.filter((id) => id !== civ.id);
  }
  emit(world, {
    type: 'civ_died',
    id: civ.id,
    name: civ.name,
    cause,
    stage: stageAt(civ.stage, rules)?.id,
    stageIndex: civ.stage,
    systems: civ.systems.length,
    x: host?.x,
    y: host?.y,
  });
}

/** El jugador renombra la civilización (`civ_named`). */
export function nameCiv(world: World, civ: Civ, name: string): boolean {
  const clean = name.trim().slice(0, 24);
  if (!clean || clean === civ.name) return false;
  civ.name = clean;
  const { host } = civPlace(world, civ);
  emit(world, { type: 'civ_named', id: civ.id, name: clean, x: host?.x, y: host?.y });
  return true;
}

/** Sube una etapa si tiene los elementos (sin esperar a la duración). Para Bendecir. */
export function advanceCiv(world: World, rules: Rules, civ: Civ, cause: string): boolean {
  if (civ.stage >= maxStageIndex(rules)) return false;
  const next = stageAt(civ.stage + 1, rules);
  if (!requirementMet(next?.requires, civElements(world, civ))) return false;
  setStage(world, rules, civ, civ.stage + 1, cause);
  return true;
}

/** Baja una etapa, sin pasar de civFrom. Para Maldecir y los colapsos. */
export function regressCiv(world: World, rules: Rules, civ: Civ, cause: string): boolean {
  if (civ.stage <= stageIndex(rules.life.civFrom, rules)) return false;
  civ.stableYears = 0;
  setStage(world, rules, civ, civ.stage - 1, cause);
  return true;
}

/** Fabrica el siguiente elemento sintético (`lab_element` y `element_discovered`). */
function makeLabElement(world: World, rules: Rules, civ: Civ, z: number): void {
  const factory = stageAt(civ.stage, rules)?.lab ?? 'lab';
  const { planet, host } = civPlace(world, civ);
  const el = elementByZ(z);
  world.discovered[z] = { year: world.year, factory, names: [civ.name] };
  if (planet && !planet.elements.includes(z)) {
    planet.elements.push(z);
    planet.elements.sort((a, b) => a - b);
  }
  emit(world, {
    type: 'lab_element',
    civId: civ.id,
    z,
    symbol: el?.symbol ?? '',
    name: civ.name,
    factory,
    x: host?.x,
    y: host?.y,
  });
  emit(world, {
    type: 'element_discovered',
    z,
    symbol: el?.symbol ?? '',
    name: el?.name ?? '',
    factory,
    names: [civ.name],
    x: host?.x,
    y: host?.y,
  });
}

function updateLab(world: World, rules: Rules, civ: Civ, years: number): void {
  const z = nextLabElement(civ.stage, (e) => !!world.discovered[e], rules);
  if (z === null) return;
  const l = rules.life.lab;
  if (civ.labDue <= 0) {
    const pace = civBias(civ.personality, civ.race, rules, civ.lean).labPace;
    civ.labDue = randomRange(world.rng, l.everyMyMin, l.everyMyMax) * 1e6 * pace;
  }
  civ.labYears += years;
  if (civ.labYears < civ.labDue) return;
  civ.labYears = 0;
  civ.labDue = 0;
  makeLabElement(world, rules, civ, z);
}

function updateCollapse(world: World, rules: Rules, civ: Civ, years: number): boolean {
  const every = rules.life.collapseEveryMy * 1e6;
  civ.collapseYears += years;
  while (civ.collapseYears >= every) {
    civ.collapseYears -= every;
    if (nextRandom(world.rng) >= rules.life.collapseChance) continue;
    const from = civ.stage;
    if (!regressCiv(world, rules, civ, 'collapse')) continue;
    const { host } = civPlace(world, civ);
    emit(world, {
      type: 'collapse',
      civId: civ.id,
      name: civ.name,
      fromStage: stageAt(from, rules)?.id,
      stage: stageAt(civ.stage, rules)?.id,
      x: host?.x,
      y: host?.y,
    });
    return true;
  }
  return false;
}

/** Cada comprobación: tiempo, colapsos, laboratorio y paso de etapa. */
export function updateCivs(world: World, rules: Rules, years: number): void {
  for (const civ of [...world.civs]) {
    if (civPlanets(world, civ).length === 0) {
      killCiv(world, rules, civ, 'no_planets');
      continue;
    }
    civ.stageYears += years;
    civ.stableYears += years;
    if (updateCollapse(world, rules, civ, years)) continue;
    updateLab(world, rules, civ, years);
    const adv = checkAdvance(
      civ.stage,
      civ.stageYears,
      civ.stableYears,
      civElements(world, civ),
      rules,
      civ.systems.length,
      homeStageTime(world, rules, civ),
    );
    if (adv.ok) {
      // «Desatascada»: estaba parada por un elemento que ya tiene (se lo han regalado).
      setStage(world, rules, civ, civ.stage + 1, 'time', civ.stuck && civ.missing.length > 0);
    } else {
      civ.stuck = adv.ready;
      civ.missing = adv.missing;
      civ.needsStability = adv.needsStability;
      civ.missingSystems = adv.missingSystems;
    }
  }
}

/**
 * Lo que su planeta natal alarga cada etapa por su tamaño (la trampa de la supertierra: llegar al
 * espacio cuesta más). Sin planeta natal, nada.
 */
export function homeStageTime(
  world: World,
  rules: Rules,
  civ: Civ,
): Readonly<Record<string, number>> | undefined {
  const home = findPlanet(world, civ.homeId);
  return home ? categoryOf(home, rules).stageTime : undefined;
}

/** Categoría de tamaño de su planeta natal (null si ya no existe). */
export function homeSize(world: World, rules: Rules, civ: Civ): string | null {
  const home = findPlanet(world, civ.homeId);
  return home ? categoryOf(home, rules).id : null;
}

/** Duración de la etapa actual en años de juego (Infinity si no acaba). */
export function stageDuration(civ: Civ, rules: Rules): number {
  const d = stageAt(civ.stage, rules)?.durationMy;
  return d == null ? Infinity : lifeYears(d, rules);
}
