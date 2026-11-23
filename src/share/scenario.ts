// Escenario (sección 12 del GDD): un rincón de galaxia preparado, en JSON reducido. Lo mismo vale
// para los escenarios incluidos y para los códigos FE1-. Puro: del mundo al escenario y vuelta.
// Lleva gas (en bloques de GAS_BLOCK × GAS_BLOCK celdas), cuerpos, leyes y elementos descubiertos;
// los planetas, la vida y las civilizaciones no viajan (nacen otra vez de lo que hay).
import type { Condition } from '../achievements/conditions';
import type { Rules } from '../rules/config';
import { elementByZ } from '../rules/elements';
import { COMPOSITION_LENGTH, GROUP_COUNT } from '../rules/groups';
import { copyLaws, isMapSize, mapSizeIndexOf, withLaws, type Laws } from '../rules/laws';
import { REMNANT_PHASES, type Phase } from '../sim/bodies';
import { addStar, createWorld, type World } from '../sim/state';
import { rebuildDensity, setFlatLayer } from '../sim/chunks';
import { flatLayer } from '../sim/gas';
import { BAR_KEYS, type Bars, type PlanetClass } from '../rules/planets';
import { isAliveStar } from '../sim/bodies';
import { addPlanet, formPlanets, startDisk, type Planet } from '../sim/planets';
import { restoreLife } from '../sim/scenarioLife';
import { challengeProblem } from './challenge';

export const SCENARIO_VERSION = 1;
/** Lado del bloque de gas que se guarda (el bloque guarda la media de sus celdas). */
export const GAS_BLOCK = 4;
/** Escala de los números enteros del gas y de las composiciones (1e4 = cuatro decimales). */
export const SCALE = 1e4;
/** Más cuerpos que estos no se aceptan al leer (un código no debería poder colgar el juego). */
export const MAX_BODIES = 300;
/** Más planetas por estrella que estos no se aceptan al leer. */
export const MAX_PLANETS = 12;
/** Escala de las barras de un planeta (milésimas). */
export const BAR_SCALE = 1000;

/** Fases que se pueden escribir en un escenario: las estables (no las de unos segundos). */
export const SCENARIO_PHASES: readonly Phase[] = [
  'main_sequence',
  'brown_dwarf',
  'red_giant',
  ...REMNANT_PHASES,
];

/** Restricciones de un reto (cada una es una entrada de LIMITS en challenge.ts). */
export interface ChallengeLimits {
  /** Estrellas que pueden llegar a brillar en total (las del escenario y las que se enciendan). */
  maxStars?: number;
  noComets?: boolean;
  /** Sin apagar el Modo caos. */
  chaos?: boolean;
}

/** Reto: objetivo con la forma `when` de los logros, restricciones y años de las medallas. */
export interface Challenge {
  /** El objetivo en palabras («Forja oro»). */
  text: string;
  goal: Condition;
  limits?: ChallengeLimits;
  /** Millones de años para oro, plata y bronce. */
  medalsMy: [number, number, number];
}

/** Un planeta de un escenario: lo que no se puede sacar de su estrella. */
export interface ScenarioPlanet {
  /** Distancia en UA. */
  d: number;
  /** Clase: rocoso o gigante. */
  k: PlanetClass;
  /** Barras (hierro, roca, agua, gases, carbono) en milésimas. */
  b: number[];
  /** Etapa de su vida (índice en rules.life.stages); sin vida, no está. */
  l?: number;
  /** Masa en Tierras (fase 9); sin ella, se calcula al abrir como al formarse. */
  m?: number;
}

export interface ScenarioBody {
  /** Fase. */
  p: Phase;
  /** Masa en soles. */
  m: number;
  x: number;
  y: number;
  vx?: number;
  vy?: number;
  /** Edad y años en la fase, en millones de años. */
  a?: number;
  pa?: number;
  /** Nombre. */
  n?: string;
  /** Composición del gas del que nació, en partes por SCALE (vacía = primordial). */
  c?: number[];
  /**
   * Sus planetas. Sin la lista, una estrella viva forma los suyos al abrir el escenario (al azar,
   * con su gas); con la lista vacía, no tiene ninguno.
   */
  pl?: ScenarioPlanet[];
}

export interface Scenario {
  v: number;
  name: string;
  description: string;
  /** Solo las leyes que no son las normales. */
  laws: Partial<Laws>;
  cols: number;
  rows: number;
  /** Capa → media de cada bloque (×SCALE, entero), en filas de bloques. */
  gas: Record<string, number[]>;
  bodies: ScenarioBody[];
  /** Elementos que ya existen (además del hidrógeno y el helio). */
  discovered: number[];
  challenge?: Challenge;
}

const round = (v: number, decimals: number) => {
  const f = 10 ** decimals;
  return Math.round(v * f) / f;
};

/** Bloques por fila y por columna de un mapa. */
export function blockGrid(cols: number, rows: number): { bx: number; by: number } {
  return { bx: Math.ceil(cols / GAS_BLOCK), by: Math.ceil(rows / GAS_BLOCK) };
}

/** Lo que distingue a estas leyes de las normales. */
function lawDiff(laws: Laws, normal: Laws): Partial<Laws> {
  const out: Partial<Laws> = {};
  for (const k of Object.keys(normal) as Array<keyof Laws>) {
    if (laws[k] !== normal[k]) (out as Record<string, unknown>)[k] = laws[k];
  }
  return out;
}

/** Un planeta como escenario (con la etapa de su vida, si tiene). */
export function planetToScenario(p: Planet): ScenarioPlanet {
  const out: ScenarioPlanet = {
    d: round(p.distance, 2),
    k: p.cls,
    b: BAR_KEYS.map((k) => Math.round(p.bars[k] * BAR_SCALE)),
  };
  if (p.life) out.l = p.life.stage;
  if (typeof p.mass === 'number') out.m = round(p.mass, 2);
  return out;
}

/** El mundo de ahora como escenario. `normal` son las leyes de rules.json. */
export function scenarioFromWorld(
  world: World,
  normal: Laws,
  meta: { name: string; description: string; challenge?: Challenge },
): Scenario {
  const { cols, rows } = world.gas;
  const { bx, by } = blockGrid(cols, rows);
  const gas: Record<string, number[]> = {};
  for (const g of world.gas.active) {
    const layer = flatLayer(world.gas, g);
    const out = new Array<number>(bx * by).fill(0);
    let any = false;
    for (let j = 0; j < by; j++) {
      for (let i = 0; i < bx; i++) {
        let sum = 0;
        let n = 0;
        for (let y = j * GAS_BLOCK; y < Math.min(rows, (j + 1) * GAS_BLOCK); y++) {
          for (let x = i * GAS_BLOCK; x < Math.min(cols, (i + 1) * GAS_BLOCK); x++) {
            sum += layer[y * cols + x]!;
            n++;
          }
        }
        const v = Math.round((sum / Math.max(1, n)) * SCALE);
        out[j * bx + i] = v;
        if (v > 0) any = true;
      }
    }
    if (any) gas[g] = out;
  }
  const bodies = world.bodies
    .filter((b) => SCENARIO_PHASES.includes(b.phase))
    .map((b): ScenarioBody => {
      const total = b.composition.slice(0, GROUP_COUNT).reduce((s, v) => s + v, 0);
      const out: ScenarioBody = {
        p: b.phase,
        m: round(b.mass, 3),
        x: round(b.x, 2),
        y: round(b.y, 2),
      };
      if (b.vx) out.vx = round(b.vx, 4);
      if (b.vy) out.vy = round(b.vy, 4);
      if (b.age) out.a = round(b.age / 1e6, 2);
      if (b.phaseYears) out.pa = round(b.phaseYears / 1e6, 2);
      if (b.name) out.n = b.name;
      if (total > 0) out.c = b.composition.map((v) => Math.round((v / total) * SCALE));
      const planets = world.planets.filter((p) => p.hostId === b.id);
      if (planets.length || isAliveStar(b)) out.pl = planets.map(planetToScenario);
      return out;
    });
  // El hidrógeno y el helio están siempre: no hace falta escribirlos.
  const discovered = Object.keys(world.discovered)
    .map(Number)
    .filter((z) => elementByZ(z)?.source !== 'bigbang')
    .sort((a, b) => a - b);
  return {
    v: SCENARIO_VERSION,
    name: meta.name,
    description: meta.description,
    laws: lawDiff(world.laws, normal),
    cols,
    rows,
    gas,
    bodies,
    discovered,
    ...(meta.challenge ? { challenge: meta.challenge } : {}),
  };
}

/** Un universo nuevo con lo que dice el escenario. `base` son las reglas de rules.json. */
export function worldFromScenario(s: Scenario, base: Rules, seed: number): World {
  const laws = { ...copyLaws(base.laws), ...s.laws };
  // El tamaño es el del escenario (también los de antes, `map.legacySizes`).
  const sizeIndex = mapSizeIndexOf(base, s.cols, s.rows);
  laws.mapSize = sizeIndex >= 0 ? sizeIndex : 0;
  const world = createWorld(withLaws(base, laws), seed, { cols: s.cols, rows: s.rows });
  const rules = withLaws(base, world.laws, world.gas);
  const { cols, rows } = world.gas;
  const { bx } = blockGrid(cols, rows);
  for (const [key, values] of Object.entries(s.gas)) {
    const g = Number(key);
    if (!Number.isInteger(g) || g < 0 || g >= COMPOSITION_LENGTH) continue;
    const layer = new Float32Array(cols * rows);
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        layer[y * cols + x] =
          (values[Math.floor(y / GAS_BLOCK) * bx + Math.floor(x / GAS_BLOCK)] ?? 0) / SCALE;
      }
    }
    setFlatLayer(world.gas, g, layer);
  }
  rebuildDensity(world.gas);
  for (const b of s.bodies) {
    const amount = b.m / rules.gas.gasToSolar;
    const composition = b.c
      ? Array.from({ length: COMPOSITION_LENGTH }, (_, g) => ((b.c![g] ?? 0) / SCALE) * amount)
      : undefined;
    const body = addStar(
      world,
      {
        mass: b.m,
        x: b.x,
        y: b.y,
        vx: b.vx ?? 0,
        vy: b.vy ?? 0,
        age: (b.a ?? 0) * 1e6,
        name: b.n ?? '',
        phase: b.p,
        composition,
      },
      rules,
    );
    body.phaseYears = (b.pa ?? 0) * 1e6;
    if (b.pl) {
      for (const sp of b.pl) {
        const bars = Object.fromEntries(
          BAR_KEYS.map((k, i) => [k, (sp.b[i] ?? 0) / BAR_SCALE]),
        ) as unknown as Bars;
        const p = addPlanet(world, rules, body, {
          distance: sp.d,
          cls: sp.k,
          bars,
          mass: sp.m,
        });
        if (sp.l !== undefined) restoreLife(world, rules, p, body, sp.l);
      }
    } else if (isAliveStar(body)) {
      // Sin lista: forma sus planetas ya, como si acabara de nacer (no espera al disco).
      const count = startDisk(world, rules, body);
      world.disks = world.disks.filter((d) => d.hostId !== body.id);
      if (count > 0) formPlanets(world, rules, body, count);
    }
  }
  for (const z of s.discovered) {
    if (!world.discovered[z]) world.discovered[z] = { year: 0, factory: 'bigbang', names: [] };
  }
  // Lo que pasó al montar el universo no es de la partida: abrir un escenario no da logros.
  world.pending = [];
  world.journal = [];
  // Los escenarios no dan logros: solo el universo empezado de cero.
  world.fromScenario = true;
  return world;
}

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/**
 * Comprueba que un objeto leído de un código es un escenario que se puede abrir. Devuelve el
 * motivo si no lo es (en español, para enseñarlo), o null si está bien.
 */
export function scenarioProblem(raw: unknown, base: Rules): string | null {
  if (typeof raw !== 'object' || raw === null) return 'El código no tiene un escenario dentro';
  const s = raw as Partial<Scenario>;
  if (s.v !== SCENARIO_VERSION) return 'El código es de otra versión del juego';
  if (typeof s.name !== 'string' || typeof s.description !== 'string') return 'Falta el título';
  if (!isNum(s.cols) || !isNum(s.rows) || !isMapSize(base, s.cols, s.rows)) {
    return 'El mapa del código no tiene un tamaño conocido';
  }
  if (typeof s.laws !== 'object' || s.laws === null) return 'Faltan las leyes';
  for (const [k, v] of Object.entries(s.laws)) {
    const normal = (base.laws as Record<string, unknown>)[k];
    if (normal === undefined || typeof v !== typeof normal) return `Ley desconocida: ${k}`;
  }
  const { bx, by } = blockGrid(s.cols, s.rows);
  if (typeof s.gas !== 'object' || s.gas === null) return 'Falta el gas';
  for (const [k, v] of Object.entries(s.gas)) {
    const g = Number(k);
    if (!Number.isInteger(g) || g < 0 || g >= COMPOSITION_LENGTH) return 'Gas con capas raras';
    if (!Array.isArray(v) || v.length !== bx * by || !v.every((n) => isNum(n) && n >= 0)) {
      return 'El gas del código está roto';
    }
  }
  if (!Array.isArray(s.bodies) || s.bodies.length > MAX_BODIES) return 'Demasiados cuerpos';
  for (const b of s.bodies) {
    if (!b || !SCENARIO_PHASES.includes(b.p) || !isNum(b.m) || b.m <= 0)
      return 'Un cuerpo está roto';
    if (!isNum(b.x) || !isNum(b.y) || b.x < 0 || b.y < 0 || b.x > s.cols || b.y > s.rows) {
      return 'Un cuerpo está fuera del mapa';
    }
    for (const k of ['vx', 'vy', 'a', 'pa'] as const) {
      if (b[k] !== undefined && !isNum(b[k])) return 'Un cuerpo está roto';
    }
    if (b.c !== undefined && (!Array.isArray(b.c) || !b.c.every(isNum)))
      return 'Un cuerpo está roto';
    if (b.pl !== undefined) {
      if (!Array.isArray(b.pl) || b.pl.length > MAX_PLANETS) return 'Un planeta está roto';
      for (const p of b.pl) {
        const ok =
          p &&
          isNum(p.d) &&
          p.d > 0 &&
          (p.k === 'rocky' || p.k === 'giant') &&
          Array.isArray(p.b) &&
          p.b.length === BAR_KEYS.length &&
          p.b.every((v) => isNum(v) && v >= 0) &&
          (p.l === undefined || (Number.isInteger(p.l) && p.l >= 0));
        if (!ok) return 'Un planeta está roto';
      }
    }
  }
  if (
    !Array.isArray(s.discovered) ||
    !s.discovered.every((z) => Number.isInteger(z) && z >= 1 && z <= 118)
  ) {
    return 'La lista de elementos está rota';
  }
  if (s.challenge !== undefined) return challengeProblem(s.challenge);
  return null;
}
