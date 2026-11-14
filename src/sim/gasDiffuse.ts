// Difusión del gas entre trozos. Cada celda reparte `rate` de su contenido a cada vecina (4
// vecinas) con la misma fórmula y el mismo orden que la rejilla única de antes, así que con todos
// los trozos despiertos da lo mismo bit a bit. Los bordes del mapa y los trozos que no existen son
// pared (la masa se conserva). Un trozo dormido no se difunde por dentro, pero su borde con uno
// despierto sí cambia (lo que sale de uno entra en el otro). Si el gas del borde pasa de
// `spawnDensity`, el trozo vecino que falta se crea antes de difundir.
import { isMarker } from '../rules/groups';
import { chunkAt, ensureChunk, type Chunk, type GasGrid } from './chunks';

/** Vecinos de un trozo despierto durante un paso. */
interface Halo {
  c: Chunk;
  left?: Chunk;
  right?: Chunk;
  up?: Chunk;
  down?: Chunk;
  /** Celdas del trozo dentro del mapa: [ax0, ax1) × [ay0, ay1) en coordenadas locales. */
  ax0: number;
  ax1: number;
  ay0: number;
  ay1: number;
}

function nextBuffer(c: Chunk): Float32Array {
  if (!c.next || c.next.length !== c.density.length) c.next = new Float32Array(c.density.length);
  return c.next;
}

/** El trozo vecino (dx, dy) tiene alguna celda dentro del mapa. */
function slotInside(gas: GasGrid, ix: number, iy: number): boolean {
  const s = gas.size;
  return (ix + 1) * s > gas.minX && (iy + 1) * s > gas.minY && ix * s < gas.maxX && iy * s < gas.maxY;
}

/** Crea los trozos vecinos que faltan junto a un borde con gas por encima de spawnDensity. */
function spawnNeighbors(gas: GasGrid, c: Chunk): void {
  const s = gas.size;
  const d = c.density;
  const limit = gas.spawnDensity;
  const sides: Array<[number, number, (k: number) => number]> = [
    [-1, 0, (k) => k * s],
    [1, 0, (k) => k * s + s - 1],
    [0, -1, (k) => k],
    [0, 1, (k) => (s - 1) * s + k],
  ];
  for (const [dx, dy, cell] of sides) {
    const ix = c.ix + dx;
    const iy = c.iy + dy;
    if (!slotInside(gas, ix, iy) || chunkAt(gas, ix, iy)) continue;
    for (let k = 0; k < s; k++) {
      if (d[cell(k)]! > limit) {
        ensureChunk(gas, ix, iy);
        break;
      }
    }
  }
}

function haloOf(gas: GasGrid, c: Chunk): Halo {
  const s = gas.size;
  return {
    c,
    left: chunkAt(gas, c.ix - 1, c.iy),
    right: chunkAt(gas, c.ix + 1, c.iy),
    up: chunkAt(gas, c.ix, c.iy - 1),
    down: chunkAt(gas, c.ix, c.iy + 1),
    ax0: Math.max(0, gas.minX - c.x0),
    ax1: Math.min(s, gas.maxX - c.x0),
    ay0: Math.max(0, gas.minY - c.y0),
    ay1: Math.min(s, gas.maxY - c.y0),
  };
}

/** Lo que entra en las celdas del borde de un trozo dormido desde uno despierto. */
interface SleepFlux {
  chunk: Chunk;
  j: number;
  delta: number;
}

/** Difunde la capa g de un trozo despierto en `next` (valores de antes del paso en las vecinas). */
function diffuseChunk(h: Halo, g: number, r: number, s: number, next: Float32Array): void {
  const src = h.c.groups[g]!;
  const L = h.left?.groups[g];
  const R = h.right?.groups[g];
  const U = h.up?.groups[g];
  const D = h.down?.groups[g];
  const { ax0, ax1, ay0, ay1 } = h;
  // Con cuatro vecinas: la misma suma que hace la fórmula general (r + r + r + r, en ese orden),
  // para dar lo mismo bit a bit.
  const keep4 = 1 - (r + r + r + r);
  if (ax0 > 0 || ax1 < s || ay0 > 0 || ay1 < s) next.fill(0);
  for (let ly = ay0; ly < ay1; ly++) {
    const row = ly * s;
    // Fila de arriba y de abajo (en este trozo, en el vecino o pared).
    let upArr: Float32Array | undefined;
    let upOff = 0;
    if (ly > ay0) {
      upArr = src;
      upOff = row - s;
    } else if (ly === 0 && U) {
      upArr = U;
      upOff = (s - 1) * s;
    }
    let downArr: Float32Array | undefined;
    let downOff = 0;
    if (ly < ay1 - 1) {
      downArr = src;
      downOff = row + s;
    } else if (ly === s - 1 && D) {
      downArr = D;
      downOff = 0;
    }
    // Las celdas de los extremos de la fila, con la fórmula general.
    edgeCell(src, next, row, ax0, ax0, ax1, s, r, L, R, upArr, upOff, downArr, downOff);
    if (ax1 - 1 > ax0) {
      edgeCell(src, next, row, ax1 - 1, ax0, ax1, s, r, L, R, upArr, upOff, downArr, downOff);
    }
    if (upArr && downArr) {
      for (let lx = ax0 + 1; lx < ax1 - 1; lx++) {
        const i = row + lx;
        next[i] =
          src[i]! * keep4 +
          (((src[i - 1]! + src[i + 1]!) + upArr[upOff + lx]!) + downArr[downOff + lx]!) * r;
      }
    } else {
      for (let lx = ax0 + 1; lx < ax1 - 1; lx++) {
        edgeCell(src, next, row, lx, ax0, ax1, s, r, L, R, upArr, upOff, downArr, downOff);
      }
    }
  }
}

/** Una celda con la fórmula general: cuenta solo las vecinas que existen. */
function edgeCell(
  src: Float32Array,
  next: Float32Array,
  row: number,
  lx: number,
  ax0: number,
  ax1: number,
  s: number,
  r: number,
  L: Float32Array | undefined,
  R: Float32Array | undefined,
  upArr: Float32Array | undefined,
  upOff: number,
  downArr: Float32Array | undefined,
  downOff: number,
): void {
  const i = row + lx;
  const v = src[i]!;
  let out = 0;
  let inflow = 0;
  if (lx > ax0) {
    out += r;
    inflow += src[i - 1]!;
  } else if (lx === 0 && L) {
    out += r;
    inflow += L[row + s - 1]!;
  }
  if (lx < ax1 - 1) {
    out += r;
    inflow += src[i + 1]!;
  } else if (lx === s - 1 && R) {
    out += r;
    inflow += R[row]!;
  }
  if (upArr) {
    out += r;
    inflow += upArr[upOff + lx]!;
  }
  if (downArr) {
    out += r;
    inflow += downArr[downOff + lx]!;
  }
  next[i] = v * (1 - out) + inflow * r;
}

/** Lo que pasa por el borde entre el trozo despierto y sus vecinos dormidos (capa g). */
function sleepFluxes(h: Halo, g: number, r: number, s: number, out: SleepFlux[]): void {
  const src = h.c.groups[g]!;
  const sides: Array<[Chunk | undefined, (k: number) => number, (k: number) => number, boolean]> = [
    [h.left, (k) => k * s, (k) => k * s + s - 1, h.ax0 === 0],
    [h.right, (k) => k * s + s - 1, (k) => k * s, h.ax1 === s],
    [h.up, (k) => k, (k) => (s - 1) * s + k, h.ay0 === 0],
    [h.down, (k) => (s - 1) * s + k, (k) => k, h.ay1 === s],
  ];
  for (const [n, mine, theirs, open] of sides) {
    if (!n || n.awake || !open) continue;
    const other = n.groups[g]!;
    // Solo las celdas del borde que están dentro del mapa (filas o columnas del rectángulo).
    const vertical = n === h.left || n === h.right;
    const k0 = vertical ? h.ay0 : h.ax0;
    const k1 = vertical ? h.ay1 : h.ax1;
    for (let k = k0; k < k1; k++) {
      const delta = r * (src[mine(k)]! - other[theirs(k)]!);
      if (delta !== 0) out.push({ chunk: n, j: theirs(k), delta });
    }
  }
}

/**
 * Difunde el gas de los trozos despiertos. Los bordes del mapa y los trozos que faltan son pared,
 * así que la masa total se conserva. Solo se procesan las capas que tienen algo.
 */
export function diffuse(gas: GasGrid, rate: number): void {
  if (rate <= 0) return;
  const r = Math.min(rate, 0.2);
  const s = gas.size;
  for (const c of [...gas.chunks.values()]) if (c.awake) spawnNeighbors(gas, c);
  const halos: Halo[] = [];
  for (const c of gas.chunks.values()) if (c.awake) halos.push(haloOf(gas, c));
  for (const h of halos) h.c.density.fill(0);
  const fluxes: SleepFlux[] = [];
  for (const g of gas.active) {
    // Primero todo con los valores de antes; luego se escribe.
    for (const h of halos) diffuseChunk(h, g, r, s, nextBuffer(h.c));
    fluxes.length = 0;
    for (const h of halos) sleepFluxes(h, g, r, s, fluxes);
    for (const h of halos) h.c.groups[g]!.set(nextBuffer(h.c));
    const marker = isMarker(g);
    for (const f of fluxes) {
      f.chunk.groups[g]![f.j]! += f.delta;
      if (!marker) f.chunk.density[f.j]! += f.delta;
    }
    if (marker) continue;
    for (const h of halos) {
      const d = h.c.density;
      const src = h.c.groups[g]!;
      for (let j = 0; j < d.length; j++) d[j]! += src[j]!;
    }
  }
}
