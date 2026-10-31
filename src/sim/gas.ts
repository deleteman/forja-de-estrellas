// Rejilla de gas: densidad por celda y 8 grupos de elementos. La densidad es siempre la suma
// de los grupos. Las unidades son «densidad»; rules.gas.gasToSolar las pasa a soles.
// Tras los grupos van las marcas (linaje, carbono, hierro; ver rules/groups.ts), que viajan con
// el gas pero no son masa.
import { COMPOSITION_LENGTH, isMarker } from '../rules/groups';

export { CARBON, COMPOSITION_LENGTH, GROUPS, GROUP_COUNT, IRON, LINEAGE } from '../rules/groups';

export interface GasGrid {
  cols: number;
  rows: number;
  density: Float32Array;
  /** 8 grupos de elementos más las marcas (linaje, carbono, hierro). */
  groups: Float32Array[];
  /** Capas que alguna vez han tenido algo (las demás se saltan por rendimiento). */
  active: number[];
}

/** Composición: cantidad (en densidad) de cada grupo, más las marcas tras los grupos. */
export type Composition = number[];

export function emptyComposition(): Composition {
  return new Array<number>(COMPOSITION_LENGTH).fill(0);
}

export function createGas(cols: number, rows: number): GasGrid {
  const n = cols * rows;
  return {
    cols,
    rows,
    density: new Float32Array(n),
    groups: Array.from({ length: COMPOSITION_LENGTH }, () => new Float32Array(n)),
    active: [],
  };
}

export function markActive(gas: GasGrid, g: number): void {
  if (!gas.active.includes(g)) {
    gas.active.push(g);
    gas.active.sort((a, b) => a - b);
  }
}

export function inBounds(gas: GasGrid, cx: number, cy: number): boolean {
  return cx >= 0 && cy >= 0 && cx < gas.cols && cy < gas.rows;
}

/** Densidad total de la rejilla. */
export function totalGas(gas: GasGrid): number {
  let sum = 0;
  for (let i = 0; i < gas.density.length; i++) sum += gas.density[i]!;
  return sum;
}

/** Fracción de la celda que no es hidrógeno ni helio (0..1). */
export function metallicity(gas: GasGrid, i: number): number {
  const d = gas.density[i]!;
  if (d <= 0) return 0;
  return Math.max(0, 1 - (gas.groups[0]![i]! + gas.groups[1]![i]!) / d);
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
  const x0 = Math.max(0, Math.floor(x - r));
  const x1 = Math.min(gas.cols - 1, Math.floor(x + r));
  const y0 = Math.max(0, Math.floor(y - r));
  const y1 = Math.min(gas.rows - 1, Math.floor(y + r));
  for (let cy = y0; cy <= y1; cy++) {
    for (let cx = x0; cx <= x1; cx++) {
      const d = Math.hypot(cx + 0.5 - x, cy + 0.5 - y);
      if (d > r) continue;
      fn(cy * gas.cols + cx, 1 - (d / (r + 1)) * 0.7);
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
  const room = Math.max(0, maxDensity - gas.density[i]!);
  const add = Math.min(amount, room);
  if (add <= 0) return 0;
  let total = 0;
  for (let g = 0; g < COMPOSITION_LENGTH; g++) {
    const part = add * (fractions[g] ?? 0);
    if (part <= 0) continue;
    markActive(gas, g);
    gas.groups[g]![i]! += part;
    if (!isMarker(g)) total += part;
  }
  gas.density[i]! += total;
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
  if (f === 0 || gas.density[i]! <= 0) return 0;
  let taken = 0;
  for (const g of gas.active) {
    const arr = gas.groups[g]!;
    const part = arr[i]! * f;
    arr[i] = arr[i]! - part;
    if (!isMarker(g)) taken += part;
    if (into) into[g] = (into[g] ?? 0) + part;
  }
  gas.density[i] = Math.max(0, gas.density[i]! - taken);
  if (gas.density[i]! < 1e-7) clearCell(gas, i);
  return taken;
}

/** Añade una composición absoluta a una celda (sin tope). */
export function addComposition(gas: GasGrid, i: number, comp: Composition): void {
  let total = 0;
  for (let g = 0; g < COMPOSITION_LENGTH; g++) {
    const part = comp[g] ?? 0;
    if (part <= 0) continue;
    markActive(gas, g);
    gas.groups[g]![i]! += part;
    if (!isMarker(g)) total += part;
  }
  gas.density[i]! += total;
}

function clearCell(gas: GasGrid, i: number): void {
  gas.density[i] = 0;
  for (const g of gas.active) gas.groups[g]![i] = 0;
}

/** Mueve una fracción del gas de la celda `from` a la celda `to` (conserva la masa). */
export function moveFraction(gas: GasGrid, from: number, to: number, fraction: number): void {
  const f = Math.min(1, Math.max(0, fraction));
  if (f === 0 || from === to || gas.density[from]! <= 0) return;
  let moved = 0;
  for (const g of gas.active) {
    const arr = gas.groups[g]!;
    const part = arr[from]! * f;
    if (part === 0) continue;
    arr[from] = arr[from]! - part;
    arr[to] = arr[to]! + part;
    if (!isMarker(g)) moved += part;
  }
  gas.density[from] = gas.density[from]! - moved;
  gas.density[to] = gas.density[to]! + moved;
}

const scratch = { buf: new Float32Array(0) };

/**
 * Difusión: cada celda reparte `rate` de su contenido a cada vecina (4 vecinas). Los bordes son
 * cerrados, así que la masa total se conserva. Solo se procesan las capas que tienen algo.
 */
export function diffuse(gas: GasGrid, rate: number): void {
  if (rate <= 0) return;
  const r = Math.min(rate, 0.2);
  const { cols, rows } = gas;
  const n = cols * rows;
  if (scratch.buf.length !== n) scratch.buf = new Float32Array(n);
  const next = scratch.buf;
  gas.density.fill(0);
  for (const g of gas.active) {
    const src = gas.groups[g]!;
    for (let y = 0; y < rows; y++) {
      const row = y * cols;
      for (let x = 0; x < cols; x++) {
        const i = row + x;
        const v = src[i]!;
        let out = 0;
        let inflow = 0;
        if (x > 0) {
          out += r;
          inflow += src[i - 1]!;
        }
        if (x < cols - 1) {
          out += r;
          inflow += src[i + 1]!;
        }
        if (y > 0) {
          out += r;
          inflow += src[i - cols]!;
        }
        if (y < rows - 1) {
          out += r;
          inflow += src[i + cols]!;
        }
        next[i] = v * (1 - out) + inflow * r;
      }
    }
    src.set(next);
    if (isMarker(g)) continue;
    for (let i = 0; i < n; i++) gas.density[i]! += src[i]!;
  }
}
