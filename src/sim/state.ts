// Estado del mundo y operaciones básicas sobre él (eventos, cuerpos, descubrimientos).
// El paso de simulación está en world.ts.
import type { Rules } from '../rules/config';
import { ELEMENTS } from '../rules/elements';
import { copyLaws, mapSizeFor, type Laws, type MapSize } from '../rules/laws';
import { createStar, type Body, type StarSpec } from './bodies';
import { JOURNAL_LIMIT, type SimEvent } from './events';
import { createGas, type GasGrid } from './gas';
import type { Civ } from './civ';
import type { Belt, Disk, Impact, Planet, Rogue } from './planets';
import { MOON_ID_BASE } from './moonIds';
import type { Bolide } from './bolides';
import type { Ship } from './ships';
import type { RngState } from './rng';
import type { StarSystem } from './starSystems';
import type { Watch } from './chunkSleep';
import type { TerraformProject } from './terraform';
import type { Notable } from './people/notables';

/** Cuándo y cómo se forjó por primera vez un elemento. */
export interface Discovery {
  year: number;
  /** Fábrica que lo hizo («supernova», «kilonova»...). */
  factory: string;
  /** Nombres de las estrellas que lo forjaron. */
  names: string[];
}

export interface World {
  /** Año del universo. */
  year: number;
  gas: GasGrid;
  bodies: Body[];
  nextId: number;
  /** Últimos eventos (recortado a JOURNAL_LIMIT). */
  journal: SimEvent[];
  /** Eventos todavía no repartidos al resto del juego. */
  pending: SimEvent[];
  rng: RngState;
  /** Elementos que ya existen en este universo, por número atómico. */
  discovered: Record<number, Discovery>;
  /** Elementos sembrados a mano que recuerda cada casilla de gas (sim/seeds.ts). */
  seeds: Record<number, number[]>;
  /** Parejas que el poder Atraer está juntando. */
  attractions: Array<[number, number]>;
  /** Parejas caníbales ya anunciadas (para no repetir el evento). */
  cannibals: string[];
  planets: Planet[];
  nextPlanetId: number;
  /** Lunas (fase 10, sim/moons.ts): planetas con `hostPlanetId`, en su propia lista y sus ids. */
  moons: Planet[];
  nextMoonId: number;
  /** Discos que todavía giran antes de condensarse en planetas. */
  disks: Disk[];
  /** Sucesos con fecha: rayos cósmicos que llegarán tras una supernova. */
  late: LateEvent[];
  civs: Civ[];
  nextCivId: number;
  /** Años acumulados desde la última comprobación de la vida. */
  lifeClock: number;
  /** Año de la última comprobación de la vida. */
  lifeCheckedYear: number;
  /** Número de orden del próximo evento (cada evento lleva el suyo en `seq`). */
  nextSeq: number;
  /** Último evento que ya ha mirado la vida (para enterarse de las catástrofes). */
  lifeSeq: number;
  /** Ya se confirmó una vez borrar una civilización interestelar (solo se pregunta una vez). */
  apocalypseAsked: boolean;
  /** Choques entre planetas en curso y cinturones de asteroides que dejaron. */
  impacts: Impact[];
  nextImpactId: number;
  belts: Belt[];
  nextBeltId: number;
  /** Cometas y asteroides lanzados a un planeta, de camino o chocando (sim/bolides.ts). */
  bolides: Bolide[];
  nextBolideId: number;
  /** Planetas errantes que cruzan el mapa. */
  rogues: Rogue[];
  /** Naves interestelares en camino (sim/ships.ts). */
  ships: Ship[];
  nextShipId: number;
  /** Estrellas dobles, triples... (sim/starSystems.ts). */
  systems: StarSystem[];
  nextSystemId: number;
  /** Último evento que ya han mirado los sistemas múltiples (supernovas de sus estrellas). */
  systemSeq: number;
  /** Último evento que ya ha mirado el clima y años desde su última evaluación (sim/climate.ts). */
  climateSeq: number;
  climateClock: number;
  /** Obras de terraformación en curso (sim/terraform.ts) y último evento que han mirado. */
  terraforms: TerraformProject[];
  terraformSeq: number;
  /** Gente de la superficie que el jugador cambió (sim/people/notables.ts). */
  notables: Notable[];
  /** Semilla fija de la partida: con el id de cada planeta da el mapa de su superficie. */
  mapSeed: number;
  /**
   * Leyes del universo de esta partida (sección 9 del GDD). El juego las pone en sus reglas
   * (`withLaws`), así que cambiarlas aquí cambia la simulación en caliente.
   */
  laws: Laws;
  /** Años que lleva el modo caos desde su último evento (sim/chaos.ts). */
  chaosYears: number;
  /** Año en que se cambió cada ley por última vez (las que faltan, desde el principio). */
  lawSince: Record<string, number>;
  /**
   * Universo que salió de un escenario (incluido, código o reto), no de cero: lo que pasa en él no
   * da logros (solo los de fuera de la simulación: compartir, abrir códigos, ganar retos).
   */
  fromScenario: boolean;
  /**
   * Lo que se ve del mapa (lo pone el juego desde la cámara; no se guarda). Decide qué trozos de
   * gas se difunden (sim/chunkSleep.ts); sin él, todos.
   */
  watch?: Watch;
}

/** Algo que pasará en un año concreto (p. ej. rayos cósmicos 100 millones de años después). */
export interface LateEvent {
  kind: 'cosmic_rays';
  year: number;
  x: number;
  y: number;
  names: string[];
}

/**
 * Un universo vacío, con el mapa del tamaño que dice la ley (o `size`, el de un escenario) y una
 * copia de las leyes.
 */
export function createWorld(rules: Rules, seed = 1, size: MapSize = mapSizeFor(rules)): World {
  const world: World = {
    year: 0,
    gas: createGas(
      size.cols,
      size.rows,
      rules.chunks,
      size.infinite ? rules.map.infinite.limit : undefined,
    ),
    bodies: [],
    nextId: 1,
    journal: [],
    pending: [],
    rng: { seed },
    discovered: {},
    seeds: {},
    attractions: [],
    cannibals: [],
    planets: [],
    nextPlanetId: 1,
    moons: [],
    nextMoonId: MOON_ID_BASE,
    disks: [],
    late: [],
    civs: [],
    nextCivId: 1,
    lifeClock: 0,
    lifeCheckedYear: 0,
    nextSeq: 1,
    lifeSeq: 0,
    apocalypseAsked: false,
    impacts: [],
    nextImpactId: 1,
    belts: [],
    nextBeltId: 1,
    bolides: [],
    nextBolideId: 1,
    ships: [],
    nextShipId: 1,
    rogues: [],
    systems: [],
    nextSystemId: 1,
    systemSeq: 0,
    climateSeq: 0,
    climateClock: 0,
    terraforms: [],
    terraformSeq: 0,
    notables: [],
    mapSeed: seed,
    laws: copyLaws(rules.laws),
    chaosYears: 0,
    lawSince: {},
    fromScenario: false,
  };
  // Hidrógeno y helio están desde el principio (sin evento: no es un descubrimiento).
  for (const e of ELEMENTS) {
    if (e.source === 'bigbang') world.discovered[e.z] = { year: 0, factory: 'bigbang', names: [] };
  }
  return world;
}

/** Añade un evento al diario y a la cola de pendientes. */
export function emit(world: World, event: Omit<SimEvent, 'year'> & { year?: number }): SimEvent {
  const e: SimEvent = { ...event, year: event.year ?? world.year } as SimEvent;
  e.seq = world.nextSeq++;
  world.journal.push(e);
  if (world.journal.length > JOURNAL_LIMIT) {
    world.journal.splice(0, world.journal.length - JOURNAL_LIMIT);
  }
  world.pending.push(e);
  return e;
}

/** Saca los eventos pendientes (para publicarlos en el bus). */
export function drainEvents(world: World): SimEvent[] {
  const out = world.pending;
  world.pending = [];
  return out;
}

/** Crea una estrella con un id nuevo y la añade al mundo (sin emitir eventos). */
export function addStar(world: World, spec: StarSpec, rules: Rules): Body {
  const star = createStar(world.nextId++, spec, rules);
  world.bodies.push(star);
  return star;
}

/**
 * Índice id → posición de cada lista de cuerpos (no se guarda). Se comprueba en cada consulta y se
 * rehace si la lista cambió (push, filter, splice): así da siempre lo mismo que buscar uno a uno,
 * pero en O(1) cuando nada se ha movido. Con miles de colonias, findBody se llama millones de veces.
 */
const bodyIndex = new WeakMap<Body[], Map<number, number>>();

function indexBodies(bodies: Body[]): Map<number, number> {
  const index = new Map<number, number>();
  for (let i = 0; i < bodies.length; i++) {
    if (!index.has(bodies[i]!.id)) index.set(bodies[i]!.id, i);
  }
  bodyIndex.set(bodies, index);
  return index;
}

export function findBody(world: World, id: number): Body | undefined {
  const bodies = world.bodies;
  const at = bodyIndex.get(bodies)?.get(id);
  if (at !== undefined && bodies[at]?.id === id) return bodies[at];
  // Falla el índice: o la lista cambió (se rehace) o ese cuerpo ya no existe (no se rehace, así
  // preguntar por uno borrado cuesta lo mismo que antes y no reconstruye nada).
  const found = bodies.find((b) => b.id === id);
  if (found) indexBodies(bodies);
  return found;
}

export function removeBody(world: World, id: number): void {
  world.bodies = world.bodies.filter((b) => b.id !== id);
  // Sus compañeras se enteran en el siguiente paso (sim/multiples.ts limpia los sistemas).
  world.attractions = world.attractions.filter(([a, b]) => a !== id && b !== id);
}

export function elementCount(world: World): number {
  return Object.keys(world.discovered).length;
}
