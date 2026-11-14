// Gas: densidad por celda y 8 grupos de elementos. La densidad es siempre la suma de los grupos.
// Las unidades son «densidad»; rules.gas.gasToSolar las pasa a soles. Tras los grupos van las
// marcas (linaje, carbono, hierro; ver rules/groups.ts), que viajan con el gas pero no son masa.
// Vive en trozos (chunks.ts): una celda se nombra con su clave global `i` (cellKey), y estas
// funciones son lo único que el resto de la simulación necesita para leer y cambiar el gas.
import { COMPOSITION_LENGTH, isMarker } from '../rules/groups';
import { cellKey, cellRef, holdChunk, inBounds, markActive, type Chunk, type GasGrid } from './chunks';

export { CARBON, COMPOSITION_LENGTH, GROUPS, GROUP_COUNT, IRON, LINEAGE } from '../rules/groups';
export {
  cellKey,
  cellX,
  cellY,
  createGas,
  flatLayer,
  inBounds,
  markActive,
  type GasGrid,
} from './chunks';
export { diffuse } from './gasDiffuse';

/** Composición: cantidad (en densidad) de cada grupo, más las marcas tras los grupos. */
export type Composition = number[];

export function emptyComposition(): Composition {
  return new Array<number>(COMPOSITION_LENGTH).fill(0);
}

/** Densidad total del gas. */
export function totalGas(gas: GasGrid): number {
  let sum = 0;
  for (const c of gas.chunks.values()) {
    const d = c.density;
    for (let j = 0; j < d.length; j++) sum += d[j]!;
  }
  return sum;
}

/** Densidad de la celda `i` (0 si no hay trozo). */
export function densityAt(gas: GasGrid, i: number): number {
  const r = cellRef(gas, i);
  return r ? r.chunk.density[r.j]! : 0;
}

/** Cantidad de la capa g (grupo o marca) en la celda `i`. */
export function groupAt(gas: GasGrid, g: number, i: number): number {
  const r = cellRef(gas, i);
  return r ? (r.chunk.groups[g]?.[r.j] ?? 0) : 0;
}

/** Densidad de la celda (cx, cy). */
export function densityXY(gas: GasGrid, cx: number, cy: number): number {
  return inBounds(gas, cx, cy) ? densityAt(gas, cellKey(cx, cy)) : 0;
}

/** Fracción de la celda de un trozo que no es hidrógeno ni helio (0..1). */
export function chunkMetallicity(c: Chunk, j: number): number {
  const d = c.density[j]!;
  if (d <= 0) return 0;
  return Math.max(0, 1 - (c.groups[0]![j]! + c.groups[1]![j]!) / d);
}

/** Fracción de la celda `i` que no es hidrógeno ni helio (0..1). */
export function metallicity(gas: GasGrid, i: number): number {
  const r = cellRef(gas, i);
  return r ? chunkMetallicity(r.chunk, r.j) : 0;
}

/** Recorre las celdas de un círculo con un peso que cae hacia el borde (1 en el centro). */
export function forEachInCircle(
  gas: GasGrid,
  x: number,
  y: number,
  radius: number,
  fn: (i: number, weight: number) => void,
): void {
  const r = Math.max(radius, 0.5);
  const x0 = Math.max(gas.minX, Math.floor(x - r));
  const x1 = Math.min(gas.maxX - 1, Math.floor(x + r));
  const y0 = Math.max(gas.minY, Math.floor(y - r));
  const y1 = Math.min(gas.maxY - 1, Math.floor(y + r));
  for (let cy = y0; cy <= y1; cy++) {
    for (let cx = x0; cx <= x1; cx++) {
      const d = Math.hypot(cx + 0.5 - x, cy + 0.5 - y);
      if (d > r) continue;
      fn(cellKey(cx, cy), 1 - (d / (r + 1)) * 0.7);
    }
  }
}

/**
 * Añade gas con la composición dada (fracciones, que pueden incluir marcas) sin pasar de
 * maxDensity. Devuelve lo añadido.
 */
export function addGasAt(
  gas: GasGrid,
  i: number,
  amount: number,
  fractions: number[],
  maxDensity = Infinity,
): number {
  const r = cellRef(gas, i, true);
  if (!r) return 0;
  const { chunk, j } = r;
  const room = Math.max(0, maxDensity - chunk.density[j]!);
  const add = Math.min(amount, room);
  if (add <= 0) return 0;
  holdChunk(gas, chunk);
  let total = 0;
  for (let g = 0; g < COMPOSITION_LENGTH; g++) {
    const part = add * (fractions[g] ?? 0);
    if (part <= 0) continue;
    markActive(gas, g);
    chunk.groups[g]![j]! += part;
    if (!isMarker(g)) total += part;
  }
  chunk.density[j]! += total;
  return total;
}

/** Quita una fracción (0..1) del gas de la celda y la suma a `into`. Devuelve la densidad quitada. */
export function takeFraction(
  gas: GasGrid,
  i: number,
  fraction: number,
  into?: Composition,
): number {
  const f = Math.min(1, Math.max(0, fraction));
  if (f === 0) return 0;
  const r = cellRef(gas, i);
  if (!r) return 0;
  const { chunk, j } = r;
  if (chunk.density[j]! <= 0) return 0;
  holdChunk(gas, chunk);
  let taken = 0;
  for (const g of gas.active) {
    const arr = chunk.groups[g]!;
    const part = arr[j]! * f;
    arr[j] = arr[j]! - part;
    if (!isMarker(g)) taken += part;
    if (into) into[g] = (into[g] ?? 0) + part;
  }
  chunk.density[j] = Math.max(0, chunk.density[j]! - taken);
  if (chunk.density[j]! < 1e-7) clearCell(gas, chunk, j);
  return taken;
}

/** Añade una composición absoluta a una celda (sin tope). */
export function addComposition(gas: GasGrid, i: number, comp: Composition): void {
  const r = cellRef(gas, i, true);
  if (!r) return;
  const { chunk, j } = r;
  holdChunk(gas, chunk);
  let total = 0;
  for (let g = 0; g < COMPOSITION_LENGTH; g++) {
    const part = comp[g] ?? 0;
    if (part <= 0) continue;
    markActive(gas, g);
    chunk.groups[g]![j]! += part;
    if (!isMarker(g)) total += part;
  }
  chunk.density[j]! += total;
}

function clearCell(gas: GasGrid, chunk: Chunk, j: number): void {
  chunk.density[j] = 0;
  for (const g of gas.active) chunk.groups[g]![j] = 0;
}

/** Mueve una fracción del gas de una celda de un trozo a otra (conserva la masa). */
export function moveBetween(
  gas: GasGrid,
  a: Chunk,
  ja: number,
  b: Chunk,
  jb: number,
  fraction: number,
): void {
  const f = Math.min(1, Math.max(0, fraction));
  if (f === 0 || (a === b && ja === jb) || a.density[ja]! <= 0) return;
  let moved = 0;
  for (const g of gas.active) {
    const from = a.groups[g]!;
    const part = from[ja]! * f;
    if (part === 0) continue;
    const to = b.groups[g]!;
    from[ja] = from[ja]! - part;
    to[jb] = to[jb]! + part;
    if (!isMarker(g)) moved += part;
  }
  a.density[ja] = a.density[ja]! - moved;
  b.density[jb] = b.density[jb]! + moved;
}

/** Mueve una fracción del gas de la celda `from` a la celda `to` (conserva la masa). */
export function moveFraction(gas: GasGrid, from: number, to: number, fraction: number): void {
  if (from === to) return;
  const ra = cellRef(gas, from);
  if (!ra) return;
  const a = ra.chunk;
  const ja = ra.j;
  const rb = cellRef(gas, to, true);
  if (!rb) return;
  moveBetween(gas, a, ja, rb.chunk, rb.j, fraction);
}
