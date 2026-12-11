// La superficie de un planeta (sección 7 del GDD, «La superficie del planeta»). Funciones puras:
// el mapa sale siempre igual de la semilla del mundo, el id del planeta y lo que el jugador pintó,
// así que no hace falta guardarlo. Cuánto mar hay lo decide la barra de agua; qué hay en cada
// casilla, la tabla de biomas de data/surface.json (gana el primero que encaja).
import surfaceJson from '../../data/surface.json';
import type { SurfaceRules } from './config';
import { MOONS } from './moons';
import { moonSurfaceStyle } from './moonSurfaces/registry';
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
  /** Bajo el «mar» pero sin agua que se mueva (la hondonada de una luna seca). */
  still?: boolean;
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

/** Niveles del relieve, de abajo arriba. */
export const LEVELS = ['deep', 'coast', 'plain', 'mountain'] as const;
export type SurfaceLevel = (typeof LEVELS)[number];

/** Cómo se llama cada nivel (para el toque). */
export const LEVEL_LABEL: Record<SurfaceLevel, string> = {
  deep: 'mar profundo',
  coast: 'costa',
  plain: 'llano',
  mountain: 'montaña',
};

/** El nivel de una casilla por su altura. */
export function tileLevel(rel: number, s: SurfaceRules): SurfaceLevel {
  if (rel < s.levels.deepBelow) return 'deep';
  if (rel < 0) return 'coast';
  if (rel < s.levels.mountainFrom) return 'plain';
  return 'mountain';
}

/** La altura a la que queda una casilla puesta a mano en ese nivel. */
export function levelHeight(level: SurfaceLevel, s: SurfaceRules): number {
  switch (level) {
    case 'deep':
      return -s.levels.deepDepth;
    case 'coast':
      return -s.sinkDepth;
    case 'plain':
      return s.raiseHeight;
    case 'mountain':
      return s.levels.mountainHeight;
  }
}

/** El nivel de al lado: +1 sube, −1 baja (null si ya no hay más). */
export function nextLevel(level: SurfaceLevel, step: 1 | -1): SurfaceLevel | null {
  return LEVELS[LEVELS.indexOf(level) + step] ?? null;
}

export const isSeaLevel = (level: SurfaceLevel) => level === 'deep' || level === 'coast';

/** El relieve puesto a mano: casilla → nivel (planet.relief). Va aparte de los biomes pintados. */
export type SurfaceRelief = Record<string, SurfaceLevel>;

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
  /** Niveles puestos a mano (Subir y Hundir): la casilla queda a la altura de su nivel. */
  relief?: SurfaceRelief;
  /** Lo que el clima le hace al mapa (fase 9; rules/surfaceClimate.ts). Sin él, nada. */
  climate?: SurfaceClimate;
  /** Tamaño del mapa si no es el de un planeta (una luna: data/moons.json `surface`). */
  cols?: number;
  rows?: number;
}

/** El tamaño del mapa de esta entrada. */
export function surfaceSize(input: Pick<SurfaceInput, 'cols' | 'rows'>, s: SurfaceRules) {
  return { cols: input.cols ?? s.cols, rows: input.rows ?? s.rows };
}

/** Un bioma que el clima cambia por otro en una franja de latitud («*»: cualquiera de tierra). */
export interface ClimateBiomeShift {
  from: string;
  to: string;
  lat: [number, number];
}

/** El clima sobre el mapa: cuánto sube el mar, el tamaño de los casquetes y los biomas que cambian. */
export interface SurfaceClimate {
  /** Altura que sube el mar sobre lo generado (negativa: baja). Lo puesto a mano no se mueve. */
  seaShift: number;
  /** Casquetes × caps (1: como salen de la temperatura). */
  caps: number;
  shifts: ClimateBiomeShift[];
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
  /** Lo que crece en cada casilla si llega la vida, cuando el clima lo cambia (−1: lo normal). */
  grow?: Int16Array;
  /** Con lo que se generó: tipo, temperatura media y barra de agua del planeta. */
  type: string;
  tempK: number;
  water: number;
}

/** Ruido de valor con interpolación suave; da la vuelta en horizontal (u en [0, 1)). */
export function valueNoise(
  grid: Float32Array,
  gw: number,
  gh: number,
  u: number,
  v: number,
): number {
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
  // Con la barra al máximo, todo el mar que permite maxSea (la curva solo se acerca).
  if (water >= s.maxWaterBar) return s.maxSea;
  return s.maxSea * (1 - Math.exp(-Math.max(0, water) * s.seaPerWater));
}

/**
 * La barra de agua que da esta fracción de mar (la inversa de seaFractionForWater). No pasa de
 * maxWaterBar: con esa barra ya queda todo bajo el mar (o lo más que permite maxSea).
 */
export function waterForSeaFraction(fraction: number, s: SurfaceRules): number {
  if (fraction <= 0) return 0;
  if (fraction >= s.maxSea) return s.maxWaterBar;
  // Por debajo de todo el mar, nunca la barra máxima (con ella ya no queda tierra).
  const water = -Math.log(1 - fraction / s.maxSea) / s.seaPerWater;
  // (El margen sobrevive al redondeo a millonésimas con que se genera el mapa.)
  return Math.min(water, s.maxWaterBar - 1e-5);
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

/**
 * La altura de una casilla de altura `r` con la edición `code` encima: el mar la hunde al menos
 * hasta la costa, la tierra (y un bioma de tierra) la sube al menos al llano o a su `liftTo`.
 */
export function editedHeight(
  r: number,
  code: string,
  s: SurfaceRules,
  biomes: readonly BiomeDef[] = SURFACE.biomes,
): number {
  if (code === SEA) return Math.min(r, -s.sinkDepth);
  if (code === LAND) return Math.max(r, s.raiseHeight);
  const b = biomes[biomeIndex(code, biomes)];
  if (b?.sea) return Math.min(r, -s.sinkDepth);
  return Math.max(r, b?.liftTo ?? s.raiseHeight);
}

/** Las bandas de un gigante: filas de color que ondulan con el ruido. */
function bandedMap(heights: Float32Array, input: SurfaceInput, sr: SurfaceRules): SurfaceMap {
  const s = { ...sr, ...surfaceSize(input, sr) };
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
  const size = surfaceSize(input, s);
  const heights = surfaceHeights(input.seed, input.planetId, { ...s, ...size });
  if (input.cls === 'giant') return bandedMap(heights, input, s);
  const style = moonSurfaceStyle(input.type);
  if (style) return styledMap(heights, input, s, biomes);
  const n = heights.length;
  const edits = input.edits ?? {};
  const relief = input.relief ?? {};
  const edited = new Uint8Array(n);
  let seaEdits = 0;
  // El relieve a mano decide si es mar; un bioma pintado encima no lo cambia (el pincel ya los
  // dejó de acuerdo).
  for (const [key, level] of Object.entries(relief)) {
    const k = Number(key);
    if (!(k >= 0 && k < n) || edited[k]) continue;
    edited[k] = 1;
    if (isSeaLevel(level)) seaEdits++;
  }
  for (const [key, code] of Object.entries(edits)) {
    const k = Number(key);
    if (!(k >= 0 && k < n) || edited[k]) continue;
    edited[k] = 1;
    if (editIsSea(code, biomes)) seaEdits++;
  }
  const target = Math.round(seaFractionForWater(input.water, s) * n);
  const level = seaLevel(heights, edited, target, seaEdits);

  // El mar que sube o baja con el clima mueve lo generado, no lo puesto a mano.
  const shift = input.climate?.seaShift ?? 0;

  const rel = new Float32Array(n);
  const biome = new Uint8Array(n);
  let seaCount = 0;
  for (let k = 0; k < n; k++) {
    const lifted = relief[k];
    let r = lifted ? levelHeight(lifted, s) : heights[k]! - level - shift;
    const code = edited[k] ? edits[k] : undefined;
    let forced = -1;
    if (code !== undefined) {
      r = editedHeight(r, code, s, biomes);
      if (code !== SEA && code !== LAND) forced = biomeIndex(code, biomes);
    }
    rel[k] = r;
    const sea = r < 0;
    if (sea) seaCount++;
    if (forced >= 0) {
      biome[k] = forced;
      continue;
    }
    const j = Math.floor(k / size.cols);
    const tempK = tileTemp(input.tempK, latitude(j, size.rows), r, s);
    biome[k] = naturalBiome({ sea, rel: r, tempK, type: input.type, water: input.water }, biomes);
  }
  return {
    ...size,
    banded: false,
    rel,
    biome,
    seaCount,
    type: input.type,
    tempK: input.tempK,
    water: input.water,
  };
}

/**
 * La superficie de una luna con estilo (rules/moonSurfaces/): seca, sin mar de la barra de agua (el
 * de la helada está bajo el hielo), con las alturas repartidas en `surface.relief` por encima del
 * llano y las marcas del estilo (grietas, cráteres, lava) donde nadie pintó. Lo hundido a mano sí
 * queda bajo el «mar»: el agua abierta de la helada o la hondonada de la rocosa (biomas de la tabla).
 */
function styledMap(
  heights: Float32Array,
  input: SurfaceInput,
  s: SurfaceRules,
  biomes: readonly BiomeDef[],
): SurfaceMap {
  const style = moonSurfaceStyle(input.type)!;
  const { cols, rows } = surfaceSize(input, s);
  const n = heights.length;
  const edits = input.edits ?? {};
  const relief = input.relief ?? {};
  let lo = Infinity;
  let hi = -Infinity;
  for (const h of heights) {
    lo = Math.min(lo, h);
    hi = Math.max(hi, h);
  }
  const span = hi > lo ? hi - lo : 1;
  const marks = style.marks(
    seededRandom(hashSeed(input.seed, input.planetId, 0x6d73_7266)),
    cols,
    rows,
    MOONS.surface,
  );
  const rel = new Float32Array(n);
  const biome = new Uint8Array(n);
  let seaCount = 0;
  for (let k = 0; k < n; k++) {
    const lifted = relief[k];
    let r = lifted
      ? levelHeight(lifted, s)
      : s.raiseHeight + ((heights[k]! - lo) / span) * MOONS.surface.relief;
    const code = edits[k];
    if (code !== undefined) r = editedHeight(r, code, s, biomes);
    rel[k] = r;
    const sea = r < 0;
    if (sea) seaCount++;
    const painted =
      code !== undefined && code !== SEA && code !== LAND ? biomeIndex(code, biomes) : -1;
    const mark = !sea && !lifted && code === undefined ? marks.get(k) : undefined;
    const forced = painted >= 0 ? painted : mark ? biomeIndex(mark, biomes) : -1;
    if (forced >= 0) {
      biome[k] = forced;
      continue;
    }
    const tempK = tileTemp(input.tempK, latitude(Math.floor(k / cols), rows), r, s);
    biome[k] = naturalBiome({ sea, rel: r, tempK, type: input.type, water: input.water }, biomes);
  }
  return {
    cols,
    rows,
    banded: false,
    rel,
    biome,
    seaCount,
    type: input.type,
    tempK: input.tempK,
    water: input.water,
  };
}

/** ¿Es esta superficie la de una luna con estilo (seca, sin nubes ni mar propio)? */
export function isStyledMoon(type: string): boolean {
  return moonSurfaceStyle(type) !== null;
}

/** Fracción del mapa bajo el mar. */
export function seaShare(map: SurfaceMap): number {
  return map.rel.length > 0 ? map.seaCount / map.rel.length : 0;
}

/** Casillas de tierra (para contar continentes, ciudades...). */
export function isLand(map: SurfaceMap, k: number): boolean {
  return !map.banded && map.rel[k]! >= 0;
}

/** Las cuatro vecinas de una casilla (da la vuelta en horizontal, no en vertical). */
export function neighbors(k: number, cols: number, rows: number): number[] {
  const i = k % cols;
  const j = Math.floor(k / cols);
  const out = [j * cols + ((i + 1) % cols), j * cols + ((i - 1 + cols) % cols)];
  if (j > 0) out.push(k - cols);
  if (j < rows - 1) out.push(k + cols);
  return out;
}

/** Distancia en casillas (la mayor de las dos, dando la vuelta en horizontal). */
export function tileDistance(a: number, b: number, cols: number): number {
  const dx = Math.abs((a % cols) - (b % cols));
  const dy = Math.abs(Math.floor(a / cols) - Math.floor(b / cols));
  return Math.max(Math.min(dx, cols - dx), dy);
}
