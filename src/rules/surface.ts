// La superficie de un planeta (sección 7 del GDD, «La superficie del planeta»). Funciones puras:
// el mapa sale siempre igual de la semilla del mundo, el id del planeta y lo que el jugador pintó,
// así que no hace falta guardarlo. Cuánto mar hay lo decide la barra de agua; qué hay en cada
// casilla, la tabla de biomas de data/surface.json (gana el primero que encaja).
import surfaceJson from '../../data/surface.json';
import type { SurfaceRules } from './config';
import { hashSeed, seededRandom } from './names';
import type { PlanetClass } from './planets';

/** Un bioma de data/surface.json. Alturas relativas al nivel del mar (0 = la costa). */
export interface BiomeDef {
  id: string;
  label: string;
  color: string;
  tile?: string;
  /** true: solo bajo el mar; false: solo en tierra; sin poner, en los dos. */
  sea?: boolean;
  minHeight?: number;
  maxHeight?: number;
  /** Temperatura de la casilla en kelvin: [desde, hasta). */
  tempK?: [number, number];
  /** Tipos de planeta en los que sale. */
  types?: string[];
  /** Solo si la barra de agua del planeta es como mucho esto. */
  maxWater?: number;
  /** false: no sale solo al generar (lo trae la vida o un pincel). */
  natural?: boolean;
  /** La vida compleja lo hace crecer (pasto, bosque). */
  grows?: boolean;
  /** La vida compleja puede crecer encima. */
  fertile?: boolean;
  /** Pintado a mano, la casilla sube al menos a esta altura (un volcán). */
  liftTo?: number;
}

export interface SurfaceData {
  biomes: BiomeDef[];
  /** Colores de las bandas de los gigantes, por tipo de planeta. */
  bands: Record<string, string[]>;
}

export const SURFACE = surfaceJson as unknown as SurfaceData;

/** Marcas de edición que no son un bioma: tierra subida y mar hundido. */
export const LAND = 'land';
export const SEA = 'sea';

/**
 * Lo que el jugador cambió en la superficie: casilla (índice j × cols + i) → `land`, `sea` o el
 * id de un bioma pintado. Es lo único que se guarda (planet.surface).
 */
export type SurfaceEdits = Record<string, string>;

/** Lo que hace falta saber del planeta para dibujar su superficie. */
export interface SurfaceInput {
  seed: number;
  planetId: number;
  type: string;
  cls: PlanetClass;
  /** Temperatura media del planeta en kelvin. */
  tempK: number;
  /** Barra de agua (0..1). */
  water: number;
  edits?: SurfaceEdits;
}

export interface SurfaceMap {
  cols: number;
  rows: number;
  /** Gigante: bandas de nubes, sin tierra ni mar. */
  banded: boolean;
  /** Altura de cada casilla respecto al nivel del mar (negativa: bajo el agua). */
  rel: Float32Array;
  /** Índice en la lista de biomas (o de colores de banda, en un gigante). */
  biome: Uint8Array;
  /** Casillas bajo el mar. */
  seaCount: number;
  /** Con lo que se generó: tipo, temperatura media y barra de agua del planeta. */
  type: string;
  tempK: number;
  water: number;
}

/** Ruido de valor con interpolación suave; da la vuelta en horizontal (u en [0, 1)). */
function valueNoise(grid: Float32Array, gw: number, gh: number, u: number, v: number): number {
  const x = u * gw;
  const y = v * (gh - 1);
  const x0 = Math.floor(x);
  const y0 = Math.min(gh - 2, Math.floor(y));
  const fx = x - x0;
  const fy = y - y0;
  const s = (t: number) => t * t * (3 - 2 * t);
  const at = (i: number, j: number) => grid[j * gw + (((i % gw) + gw) % gw)]!;
  const a = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * s(fx);
  const b = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * s(fx);
  return a + (b - a) * s(fy);
}

/** Alturas 0..1 del planeta: siempre las mismas para la misma semilla y el mismo planeta. */
export function surfaceHeights(
  seed: number,
  planetId: number,
  s: Pick<SurfaceRules, 'cols' | 'rows' | 'octaves'>,
): Float32Array {
  const rnd = seededRandom(hashSeed(seed, planetId, 0x5f3759));
  const octaves = s.octaves.map((o) => {
    const gw = Math.max(1, Math.round(o.cells));
    const gh = Math.max(2, Math.ceil(gw / 2) + 1);
    return { gw, gh, w: o.weight, grid: Float32Array.from({ length: gw * gh }, () => rnd()) };
  });
  const total = octaves.reduce((sum, o) => sum + o.w, 0) || 1;
  const out = new Float32Array(s.cols * s.rows);
  for (let j = 0; j < s.rows; j++) {
    const v = s.rows > 1 ? j / (s.rows - 1) : 0;
    for (let i = 0; i < s.cols; i++) {
      let h = 0;
      for (const o of octaves) h += o.w * valueNoise(o.grid, o.gw, o.gh, i / s.cols, v);
      out[j * s.cols + i] = h / total;
    }
  }
  return out;
}

/** Fracción de la superficie bajo el mar con esta barra de agua: maxSea × (1 − e^(−agua × k)). */
export function seaFractionForWater(water: number, s: SurfaceRules): number {
  return s.maxSea * (1 - Math.exp(-Math.max(0, water) * s.seaPerWater));
}

/**
 * La barra de agua que da esta fracción de mar (la inversa de seaFractionForWater). No pasa de
 * maxWaterBar: con esa barra ya queda todo bajo el mar (o lo más que permite maxSea).
 */
export function waterForSeaFraction(fraction: number, s: SurfaceRules): number {
  if (fraction <= 0) return 0;
  if (fraction >= seaFractionForWater(s.maxWaterBar, s)) return s.maxWaterBar;
  return -Math.log(1 - fraction / s.maxSea) / s.seaPerWater;
}

/** Las casillas de un pincel de radio `radius` alrededor de `center` (da la vuelta a lo ancho). */
export function brushTiles(center: number, radius: number, cols: number, rows: number): number[] {
  const ci = center % cols;
  const cj = Math.floor(center / cols);
  const out: number[] = [];
  const r = Math.max(0, Math.floor(radius));
  for (let dj = -r; dj <= r; dj++) {
    const j = cj + dj;
    if (j < 0 || j >= rows) continue;
    for (let di = -r; di <= r; di++) {
      if (di * di + dj * dj > r * r + r) continue;
      out.push(j * cols + ((((ci + di) % cols) + cols) % cols));
    }
  }
  return [...new Set(out)];
}

/** Latitud de la fila j: 0 en el ecuador, 1 en los polos. */
export function latitude(j: number, rows: number): number {
  return Math.abs(((j + 0.5) / rows) * 2 - 1);
}

/** Temperatura de una casilla: más calor en el ecuador, frío en los polos y en las alturas. */
export function tileTemp(tempK: number, lat: number, rel: number, s: SurfaceRules): number {
  return tempK + s.equatorK - s.poleK * lat * lat - s.altitudeK * Math.max(0, rel);
}

/** Lo que decide el bioma de una casilla. */
export interface TileFacts {
  sea: boolean;
  rel: number;
  tempK: number;
  type: string;
  water: number;
}

/** ¿Encaja el bioma en la casilla? (sin mirar `natural`). */
export function biomeFits(b: BiomeDef, t: TileFacts): boolean {
  if (b.sea !== undefined && b.sea !== t.sea) return false;
  if (b.types && !b.types.includes(t.type)) return false;
  if (b.minHeight !== undefined && t.rel < b.minHeight) return false;
  if (b.maxHeight !== undefined && t.rel > b.maxHeight) return false;
  if (b.tempK && (t.tempK < b.tempK[0] || t.tempK >= b.tempK[1])) return false;
  if (b.maxWater !== undefined && t.water > b.maxWater) return false;
  return true;
}

/** El bioma natural de la casilla: el primero de la tabla que encaja (o el último). */
export function naturalBiome(t: TileFacts, biomes: readonly BiomeDef[] = SURFACE.biomes): number {
  for (let i = 0; i < biomes.length; i++) {
    const b = biomes[i]!;
    if (b.natural !== false && biomeFits(b, t)) return i;
  }
  return biomes.length - 1;
}

export function biomeIndex(id: string, biomes: readonly BiomeDef[] = SURFACE.biomes): number {
  return biomes.findIndex((b) => b.id === id);
}

/** ¿Deja esta edición la casilla bajo el mar? */
export function editIsSea(code: string, biomes: readonly BiomeDef[] = SURFACE.biomes): boolean {
  if (code === SEA) return true;
  if (code === LAND) return false;
  return biomes[biomeIndex(code, biomes)]?.sea === true;
}

/**
 * Nivel del mar: la altura bajo la que quedan las casillas sin editar que hacen falta para que,
 * con las hundidas a mano, el mar ocupe `target` casillas.
 */
function seaLevel(heights: Float32Array, edited: Uint8Array, target: number, seaEdits: number) {
  const free: number[] = [];
  for (let k = 0; k < heights.length; k++) if (!edited[k]) free.push(heights[k]!);
  if (free.length === 0) return 0;
  free.sort((a, b) => a - b);
  const need = Math.max(0, Math.min(free.length, target - seaEdits));
  if (need === 0) return free[0]! - 1e-3;
  if (need === free.length) return free[free.length - 1]! + 1e-3;
  return (free[need - 1]! + free[need]!) / 2;
}

/** Las bandas de un gigante: filas de color que ondulan con el ruido. */
function bandedMap(heights: Float32Array, input: SurfaceInput, s: SurfaceRules): SurfaceMap {
  const colors = SURFACE.bands[input.type] ?? SURFACE.bands.gas_giant ?? ['#e0a050'];
  const biome = new Uint8Array(heights.length);
  for (let j = 0; j < s.rows; j++) {
    for (let i = 0; i < s.cols; i++) {
      const k = j * s.cols + i;
      const wobble = (heights[k]! - 0.5) * 2 * s.bandWobble;
      const band = Math.floor((j + wobble) / Math.max(1, s.bandRows));
      biome[k] = ((band % colors.length) + colors.length) % colors.length;
    }
  }
  return {
    cols: s.cols,
    rows: s.rows,
    banded: true,
    rel: new Float32Array(heights.length),
    biome,
    seaCount: 0,
    type: input.type,
    tempK: input.tempK,
    water: input.water,
  };
}

/**
 * La superficie entera: alturas por ruido, mar según la barra de agua (contando lo hundido y lo
 * subido a mano), biomas por altura, temperatura y latitud, y encima lo pintado.
 */
export function generateSurface(
  input: SurfaceInput,
  s: SurfaceRules,
  biomes: readonly BiomeDef[] = SURFACE.biomes,
): SurfaceMap {
  const heights = surfaceHeights(input.seed, input.planetId, s);
  if (input.cls === 'giant') return bandedMap(heights, input, s);
  const n = heights.length;
  const edits = input.edits ?? {};
  const edited = new Uint8Array(n);
  let seaEdits = 0;
  for (const [key, code] of Object.entries(edits)) {
    const k = Number(key);
    if (!(k >= 0 && k < n) || edited[k]) continue;
    edited[k] = 1;
    if (editIsSea(code, biomes)) seaEdits++;
  }
  const target = Math.round(seaFractionForWater(input.water, s) * n);
  const level = seaLevel(heights, edited, target, seaEdits);

  const rel = new Float32Array(n);
  const biome = new Uint8Array(n);
  let seaCount = 0;
  for (let k = 0; k < n; k++) {
    let r = heights[k]! - level;
    const code = edited[k] ? edits[k] : undefined;
    let forced = -1;
    if (code === SEA) r = Math.min(r, -s.sinkDepth);
    else if (code === LAND) r = Math.max(r, s.raiseHeight);
    else if (code !== undefined) {
      forced = biomeIndex(code, biomes);
      const b = biomes[forced];
      if (b?.sea) r = Math.min(r, -s.sinkDepth);
      else r = Math.max(r, b?.liftTo ?? s.raiseHeight);
    }
    rel[k] = r;
    const sea = r < 0;
    if (sea) seaCount++;
    if (forced >= 0) {
      biome[k] = forced;
      continue;
    }
    const j = Math.floor(k / s.cols);
    const tempK = tileTemp(input.tempK, latitude(j, s.rows), r, s);
    biome[k] = naturalBiome({ sea, rel: r, tempK, type: input.type, water: input.water }, biomes);
  }
  return {
    cols: s.cols,
    rows: s.rows,
    banded: false,
    rel,
    biome,
    seaCount,
    type: input.type,
    tempK: input.tempK,
    water: input.water,
  };
}

/** Fracción del mapa bajo el mar. */
export function seaShare(map: SurfaceMap): number {
  return map.rel.length > 0 ? map.seaCount / map.rel.length : 0;
}

/** Casillas de tierra (para contar continentes, ciudades...). */
export function isLand(map: SurfaceMap, k: number): boolean {
  return !map.banded && map.rel[k]! >= 0;
}
