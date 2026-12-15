// Partida guardada ↔ texto JSON. Lleva número de versión desde el primer día: si el formato
// cambia, se añade una migración en MIGRATIONS y las partidas viejas siguen cargando.
import type { Rules } from '../rules/config';
import { rules as baseRules } from '../rules/config';
import { copyLaws, isMapSize, mapSizeIndexOf } from '../rules/laws';
import { hashSeed, seededRandom } from '../rules/names';
import { pickRace } from '../rules/races';
import type { ShopState } from '../achievements/shop';
import type { ChallengeState } from '../share/challenge';
import type { TrackerState } from '../achievements/tracker';
import type { Body } from '../sim/bodies';
import type { Civ } from '../sim/civ';
import type { NamedEntry } from '../journal/named';
import type { SimEvent } from '../sim/events';
import { createGas } from '../sim/gas';
import { decodeGas, encodeGas, flatToChunks, seedsFromIndex, type SavedGas } from './gasSave';
import type { Belt, Disk, Impact, Planet, Rogue } from '../sim/planets';
import type { Bolide } from '../sim/bolides';
import type { LateEvent, World } from '../sim/state';
import { bornIcy, buildMoons, MOON_ID_BASE, settleLoadedMoons } from '../sim/moons';
import type { Ship } from '../sim/ships';
import type { StarSystem } from '../sim/starSystems';
import type { Notable } from '../sim/people/notables';
import type { TerraformProject } from '../sim/terraform';

export const SAVE_VERSION = 17;

export interface SaveData {
  version: number;
  savedAt: number;
  world: SavedWorld;
  tracker: TrackerState;
  speedIndex: number;
  /** Diario del dios (eventos con plantilla). En partidas viejas no está. */
  chronicle?: SimEvent[];
  /** Índice de nombrados (journal/named.ts); falta en partidas de antes de tenerlo. */
  named?: NamedEntry[];
  /** Lo comprado en la tienda (achievements/shop.ts); falta en partidas de antes de la tienda. */
  shop?: ShopState;
  /** Medallas de los retos y el reto en marcha (share/challenge.ts); falta antes de los retos. */
  challenges?: ChallengeState;
}

interface SavedWorld {
  year: number;
  /** Tamaño del mapa (en el infinito, la zona del principio). */
  cols: number;
  rows: number;
  /** Universo sin bordes (desde la versión 15). */
  infinite?: boolean;
  /** Los trozos de gas con algo (desde la versión 15; antes, `layers` en rejilla plana). */
  gas: SavedGas;
  bodies: Body[];
  nextId: number;
  journal: World['journal'];
  seed: number;
  discovered: World['discovered'];
  /** Opcional: las partidas de antes no lo traen (se empieza sin nada sembrado). */
  seeds?: World['seeds'];
  attractions: World['attractions'];
  cannibals: string[];
  planets: Planet[];
  nextPlanetId: number;
  /** Lunas como cuerpos (desde la versión 16; antes, un número en cada planeta). */
  moons?: Planet[];
  nextMoonId?: number;
  disks: Disk[];
  late: LateEvent[];
  civs: Civ[];
  nextCivId: number;
  lifeClock: number;
  lifeCheckedYear: number;
  nextSeq: number;
  lifeSeq: number;
  apocalypseAsked: boolean;
  impacts: Impact[];
  nextImpactId: number;
  bolides?: Bolide[];
  nextBolideId?: number;
  belts: Belt[];
  nextBeltId: number;
  rogues: Rogue[];
  /** Naves interestelares (fase 8); faltan en las partidas de antes (ninguna en camino). */
  ships?: Ship[];
  nextShipId?: number;
  systems: StarSystem[];
  nextSystemId: number;
  systemSeq: number;
  /** Clima (versión 16; en las de antes, desde el último evento y sin reloj). */
  climateSeq?: number;
  climateClock?: number;
  /** Terraformación (fase 10, campos opcionales: las partidas de antes no tienen obras). */
  terraforms?: TerraformProject[];
  terraformSeq?: number;
  /** Gente de la superficie que el jugador cambió (versión 17, fase 11). */
  notables: Notable[];
  mapSeed: number;
  /** Leyes del universo (desde la versión 14; las que falten son las normales). */
  laws?: Partial<World['laws']>;
  chaosYears?: number;
  lawSince?: Record<string, number>;
  /** Salió de un escenario (las partidas de antes, de cero). */
  fromScenario?: boolean;
}

type RawSave = Record<string, unknown>;

/** Migraciones: de la versión N a la N+1. */
export const MIGRATIONS: Record<number, (old: RawSave) => RawSave> = {
  // 1 → 2 (fase 3): llegan los planetas, los discos y los sucesos con fecha.
  1: (old) => {
    const world = { ...(old.world as RawSave) };
    world.planets = [];
    world.nextPlanetId = 1;
    world.disks = [];
    world.late = [];
    return { ...old, version: 2, world };
  },
  // 2 → 3 (fase 4): llegan la vida y las civilizaciones.
  2: (old) => {
    const world = { ...(old.world as RawSave) };
    const planets = (world.planets as RawSave[] | undefined) ?? [];
    world.planets = planets.map((p) => ({
      ...p,
      life: null,
      stableYears: 0,
      lastCatastrophe: null,
    }));
    world.civs = [];
    world.nextCivId = 1;
    world.lifeClock = 0;
    world.lifeCheckedYear = world.year ?? 0;
    world.nextSeq = 1;
    world.lifeSeq = 0;
    return { ...old, version: 3, world };
  },
  // 3 → 4 (fase 4, sesión 2): las civilizaciones tienen sistemas, color, vecinas y aliadas.
  3: (old) => {
    const world = { ...(old.world as RawSave) };
    const planets = (world.planets as RawSave[] | undefined) ?? [];
    const civs = (world.civs as RawSave[] | undefined) ?? [];
    world.civs = civs.map((c) => {
      const home = planets.find((p) => p.id === c.homeId);
      return {
        ...c,
        systems: home ? [home.hostId] : [],
        color: Number(c.id) - 1,
        met: [],
        allies: [],
        colonyYears: 0,
        claimYears: 0,
      };
    });
    world.apocalypseAsked = false;
    return { ...old, version: 4, world };
  },
  // 4 → 5: choques de planetas que se ven, cinturones de asteroides, anillos y océanos de magma.
  4: (old) => {
    const world = { ...(old.world as RawSave) };
    const planets = (world.planets as RawSave[] | undefined) ?? [];
    world.planets = planets.map((p) => ({ ...p, rings: false, moltenSince: null, impactHeatK: 0 }));
    world.impacts = [];
    world.nextImpactId = 1;
    world.belts = [];
    world.nextBeltId = 1;
    return { ...old, version: 5, world };
  },
  // 5 → 6: las civilizaciones tienen bandera (un dibujo y dos colores de la paleta).
  5: (old) => {
    const world = { ...(old.world as RawSave) };
    const civs = (world.civs as RawSave[] | undefined) ?? [];
    world.civs = civs.map((c) => ({
      ...c,
      flag: {
        pattern: Number(c.id) % 8,
        colors: [Number(c.color) || 0, (Number(c.color) || 0) + 1],
      },
    }));
    return { ...old, version: 6, world };
  },
  // 6 → 7: personalidad de civilización.
  6: (old) => {
    const world = { ...(old.world as RawSave) };
    const civs = (world.civs as RawSave[] | undefined) ?? [];
    world.civs = civs.map((c) => ({ ...c, personality: 'peaceful' }));
    return { ...old, version: 7, world };
  },
  // 7 → 8: planetas errantes.
  7: (old) => ({ ...old, version: 8, world: { ...(old.world as RawSave), rogues: [] } }),
  // 8 → 9: estrellas múltiples. Las partidas viejas no tienen ninguna; los sistemas miran el
  // diario desde el último evento guardado.
  8: (old) => {
    const world = { ...(old.world as RawSave) };
    world.systems = [];
    world.nextSystemId = 1;
    world.systemSeq = Number(world.nextSeq ?? 1) - 1;
    return { ...old, version: 9, world };
  },
  // 9 → 10 (fase 5): superficies de planeta. El mapa sale de una semilla fija de la partida; en
  // las viejas se toma la del azar en el momento de cargar, y ninguna tiene ediciones todavía.
  9: (old) => {
    const world = { ...(old.world as RawSave) };
    world.mapSeed = Number(world.seed ?? 1);
    return { ...old, version: 10, world };
  },
  // 10 → 11: los cometas y asteroides lanzados viajan hasta el planeta (ninguno en camino).
  10: (old) => {
    const world = { ...(old.world as RawSave) };
    world.bolides = [];
    world.nextBolideId = 1;
    return { ...old, version: 11, world };
  },
  // 11 → 12: la superficie pasa de 96 × 48 a 192 × 96 casillas. Cada casilla vieja son cuatro:
  // las ediciones se copian a las cuatro; el origen de la vida y las capitales van a la primera.
  11: (old) => {
    const world = { ...(old.world as RawSave) };
    const planets = (world.planets as RawSave[] | undefined) ?? [];
    world.planets = planets.map((p) => {
      const out: RawSave = { ...p };
      const edits = p.surface as Record<string, string> | undefined;
      if (edits) {
        const scaled: Record<string, string> = {};
        for (const [k, code] of Object.entries(edits)) {
          for (const nk of upscaleTile(Number(k))) scaled[String(nk)] = code;
        }
        out.surface = scaled;
      }
      const life = p.life as RawSave | null | undefined;
      if (life) {
        const l: RawSave = { ...life };
        if (typeof l.tile === 'number') l.tile = upscaleTile(l.tile)[0];
        const peoples = l.peoples as RawSave[] | undefined;
        if (peoples) {
          l.peoples = peoples.map((pp) =>
            typeof pp.tile === 'number' ? { ...pp, tile: upscaleTile(pp.tile)[0] } : pp,
          );
        }
        out.life = l;
      }
      return out;
    });
    return { ...old, version: 12, world };
  },
  // 12 → 13: raza y retrato de las civilizaciones (data/races.json). Las viejas reciben una raza
  // al azar con semilla de su id (sin mirar su planeta: puede que ya no exista). Las muestras de
  // población (planet.stats) empiezan vacías.
  12: (old) => {
    const world = { ...(old.world as RawSave) };
    const civs = (world.civs as RawSave[] | undefined) ?? [];
    world.civs = civs.map((c) => {
      const rnd = seededRandom(hashSeed(Number(c.id) || 0, 0x2ace));
      return { ...c, race: pickRace(rnd(), '', 0).id, look: Math.floor(rnd() * 0x7fffffff) };
    });
    return { ...old, version: 13, world };
  },
  // 13 → 14: leyes del universo guardadas con el mundo (fase 6). Las partidas viejas se jugaron
  // con las leyes normales: `laws` queda vacío y al leer se toman las de rules.json.
  13: (old) => ({ ...old, version: 14, world: { ...(old.world as RawSave), chaosYears: 0 } }),
  // 14 → 15 (fase 8): el gas por trozos y las semillas por la clave global de la celda. La ley
  // Tamaño del mapa cambia de lista (sale 64 × 48, entra 512 × 512): se rehace desde el tamaño.
  14: (old) => {
    const world = { ...(old.world as RawSave) };
    const cols = Number(world.cols);
    const rows = Number(world.rows);
    world.gas = flatToChunks(cols, rows, (world.layers as Record<string, string>) ?? {});
    delete world.layers;
    world.seeds = seedsFromIndex((world.seeds as Record<string, number[]>) ?? {}, cols);
    const laws = world.laws as RawSave | undefined;
    if (laws && 'mapSize' in laws) {
      laws.mapSize = Math.max(0, mapSizeIndexOf(baseRules, cols, rows));
    }
    return { ...old, version: 15, world };
  },
  // 15 → 16 (fase 10): las lunas pasan de ser un número del planeta a cuerpos, generados con la
  // semilla de la partida y el id de cada planeta. Las grandes son las de sus choques medios
  // (historia `impact` / `moon`). Sin tipo: lo reciben al cargar (settleLoadedMoons).
  15: (old) => {
    const world = { ...(old.world as RawSave) };
    const mapSeed = Number(world.mapSeed ?? world.seed ?? 1);
    let nextId = MOON_ID_BASE;
    const moons: Planet[] = [];
    const convert = (raw: RawSave): { planet: RawSave; moons: Planet[] } => {
      const { moons: count, ...planet } = raw;
      const host = planet as unknown as Planet;
      const n = Math.max(0, Math.floor(Number(count) || 0));
      const made = buildMoons(
        host,
        n,
        bornIcy(host, baseRules),
        mapSeed,
        nextId,
        Number(world.year ?? 0),
      );
      nextId += made.length;
      const bigs = (host.history ?? []).filter(
        (h) => h.kind === 'impact' && h.value === 'moon',
      ).length;
      // Las grandes, las últimas (llegaron después, con un choque).
      for (const m of made.slice(n - Math.min(bigs, n))) {
        m.moon = { ...m.moon!, big: true, tide: 'none', ocean: false };
      }
      return { planet, moons: made };
    };
    world.planets = ((world.planets as RawSave[] | undefined) ?? []).map((p) => {
      const c = convert(p);
      moons.push(...c.moons);
      return c.planet;
    });
    world.rogues = ((world.rogues as RawSave[] | undefined) ?? []).map((r) => {
      const c = convert(r.planet as RawSave);
      return { ...r, planet: c.planet, ...(c.moons.length > 0 ? { moons: c.moons } : {}) };
    });
    world.moons = moons;
    world.nextMoonId = nextId;
    return { ...old, version: 16, world };
  },
  // 16 → 17 (fase 11, hito 5): la gente tocada se guarda (notables); antes no había ninguno.
  16: (old) => ({ ...old, version: 17, world: { ...(old.world as RawSave), notables: [] } }),
};

/** Las cuatro casillas de 192 × 96 que ocupa una de 96 × 48. */
export function upscaleTile(k: number, oldCols = 96): number[] {
  const i = k % oldCols;
  const j = Math.floor(k / oldCols);
  const cols = oldCols * 2;
  const a = 2 * j * cols + 2 * i;
  return [a, a + 1, a + cols, a + cols + 1];
}

/** Cuántos eventos del diario se guardan (el diario completo puede ser grande). */
const JOURNAL_SAVED = 300;

export function serialize(
  world: World,
  tracker: TrackerState,
  speedIndex: number,
  now = Date.now(),
  chronicle: SimEvent[] = [],
  named: NamedEntry[] = [],
  shop: ShopState = { bought: {} },
  challenges: ChallengeState = { best: {} },
): string {
  const data: SaveData = {
    version: SAVE_VERSION,
    savedAt: now,
    world: {
      year: world.year,
      cols: world.gas.cols,
      rows: world.gas.rows,
      ...(world.gas.infinite ? { infinite: true } : {}),
      gas: encodeGas(world.gas),
      bodies: world.bodies,
      nextId: world.nextId,
      journal: world.journal.slice(-JOURNAL_SAVED),
      seed: world.rng.seed,
      discovered: world.discovered,
      seeds: world.seeds,
      attractions: world.attractions,
      cannibals: world.cannibals,
      planets: world.planets,
      nextPlanetId: world.nextPlanetId,
      moons: world.moons,
      nextMoonId: world.nextMoonId,
      disks: world.disks,
      late: world.late,
      civs: world.civs,
      nextCivId: world.nextCivId,
      lifeClock: world.lifeClock,
      lifeCheckedYear: world.lifeCheckedYear,
      nextSeq: world.nextSeq,
      lifeSeq: world.lifeSeq,
      apocalypseAsked: world.apocalypseAsked,
      impacts: world.impacts,
      nextImpactId: world.nextImpactId,
      belts: world.belts,
      nextBeltId: world.nextBeltId,
      bolides: world.bolides,
      nextBolideId: world.nextBolideId,
      rogues: world.rogues,
      ships: world.ships,
      nextShipId: world.nextShipId,
      systems: world.systems,
      nextSystemId: world.nextSystemId,
      systemSeq: world.systemSeq,
      climateSeq: world.climateSeq,
      climateClock: world.climateClock,
      terraforms: world.terraforms,
      terraformSeq: world.terraformSeq,
      notables: world.notables,
      mapSeed: world.mapSeed,
      laws: world.laws,
      chaosYears: world.chaosYears,
      lawSince: world.lawSince,
      ...(world.fromScenario ? { fromScenario: true } : {}),
    },
    tracker,
    speedIndex,
    chronicle,
    named,
    shop,
    challenges,
  };
  return JSON.stringify(data);
}

export interface Loaded {
  world: World;
  tracker: TrackerState;
  speedIndex: number;
  savedAt: number;
  /** Diario del dios; en partidas de antes de tenerlo, lo que quedaba en el diario del mundo. */
  chronicle: SimEvent[];
  named: NamedEntry[];
  shop: ShopState;
  challenges: ChallengeState;
}

/** Lee una partida. Devuelve null si el texto está roto o es de una versión desconocida. */
export function deserialize(text: string, rules: Rules): Loaded | null {
  try {
    let raw = JSON.parse(text) as Record<string, unknown>;
    let version = Number(raw.version);
    if (!Number.isInteger(version) || version < 1 || version > SAVE_VERSION) return null;
    while (version < SAVE_VERSION) {
      const migrate = MIGRATIONS[version];
      if (!migrate) return null;
      raw = migrate(raw);
      version++;
    }
    const data = raw as unknown as SaveData;
    const w = data.world;
    const infinite = w.infinite === true;
    if (!isMapSize(rules, w.cols, w.rows, infinite)) return null;
    const limit = infinite ? rules.map.infinite.limit : undefined;
    const gas = createGas(w.cols, w.rows, rules.chunks, limit);
    if (!w.gas || !Array.isArray(w.gas.chunks) || !decodeGas(gas, w.gas)) return null;
    const world: World = {
      year: w.year,
      gas,
      bodies: w.bodies,
      nextId: w.nextId,
      journal: w.journal ?? [],
      pending: [],
      rng: { seed: w.seed },
      discovered: w.discovered ?? {},
      seeds: w.seeds ?? {},
      attractions: w.attractions ?? [],
      cannibals: w.cannibals ?? [],
      planets: w.planets ?? [],
      nextPlanetId: w.nextPlanetId ?? 1,
      moons: w.moons ?? [],
      nextMoonId: w.nextMoonId ?? MOON_ID_BASE,
      disks: w.disks ?? [],
      late: w.late ?? [],
      civs: w.civs ?? [],
      nextCivId: w.nextCivId ?? 1,
      lifeClock: w.lifeClock ?? 0,
      lifeCheckedYear: w.lifeCheckedYear ?? w.year,
      nextSeq: w.nextSeq ?? 1,
      lifeSeq: w.lifeSeq ?? 0,
      apocalypseAsked: w.apocalypseAsked ?? false,
      impacts: w.impacts ?? [],
      nextImpactId: w.nextImpactId ?? 1,
      belts: w.belts ?? [],
      nextBeltId: w.nextBeltId ?? 1,
      bolides: w.bolides ?? [],
      nextBolideId: w.nextBolideId ?? 1,
      rogues: w.rogues ?? [],
      ships: w.ships ?? [],
      nextShipId: w.nextShipId ?? 1,
      systems: w.systems ?? [],
      nextSystemId: w.nextSystemId ?? 1,
      systemSeq: w.systemSeq ?? (w.nextSeq ?? 1) - 1,
      climateSeq: w.climateSeq ?? (w.nextSeq ?? 1) - 1,
      climateClock: w.climateClock ?? 0,
      terraforms: w.terraforms ?? [],
      terraformSeq: w.terraformSeq ?? (w.nextSeq ?? 1) - 1,
      notables: w.notables ?? [],
      mapSeed: w.mapSeed ?? w.seed,
      // Leyes que falten (partidas viejas o leyes nuevas): las normales de rules.json.
      laws: { ...copyLaws(rules.laws), ...(w.laws ?? {}) },
      chaosYears: w.chaosYears ?? 0,
      lawSince: w.lawSince ?? {},
      fromScenario: w.fromScenario === true,
    };
    if (!Array.isArray(world.bodies) || typeof world.year !== 'number') return null;
    settleLoadedMoons(world, rules);
    return {
      world,
      tracker: data.tracker,
      speedIndex: data.speedIndex ?? 0,
      savedAt: data.savedAt,
      chronicle: data.chronicle ?? world.journal,
      named: data.named ?? [],
      shop: data.shop ?? { bought: {} },
      challenges: data.challenges ?? { best: {} },
    };
  } catch {
    return null;
  }
}
