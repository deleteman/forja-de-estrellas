// Gas por trozos (fase 8): el espacio se parte en trozos de size × size celdas que solo existen
// si alguna vez tuvieron gas. Una celda se nombra con una clave global (cellKey) que vale también
// para coordenadas negativas, así que el mismo código sirve para un mapa con bordes o sin ellos.
// Aquí están los trozos y sus claves; las operaciones sobre el gas, en gas.ts, y la difusión, en
// gasDiffuse.ts.
import { rules as baseRules } from '../rules/config';
import { COMPOSITION_LENGTH, isMarker } from '../rules/groups';

// Clave de celda: (y + OFFSET) × SPAN + (x + OFFSET). Con 2^21 por eje cabe en un entero exacto
// de JavaScript (2^42) y deja un millón de celdas (10 millones de años luz con `map.lightYearsPerCell`) a cada lado del origen.
const KEY_SPAN = 2 ** 21;
const KEY_OFFSET = 2 ** 20;

export function cellKey(cx: number, cy: number): number {
  return (cy + KEY_OFFSET) * KEY_SPAN + (cx + KEY_OFFSET);
}

export function cellX(key: number): number {
  return (key % KEY_SPAN) - KEY_OFFSET;
}

export function cellY(key: number): number {
  return Math.floor(key / KEY_SPAN) - KEY_OFFSET;
}

export interface Chunk {
  /** Clave del trozo (cellKey de sus coordenadas de trozo). */
  key: number;
  /** Coordenadas de trozo. */
  ix: number;
  iy: number;
  /** Primera celda del trozo. */
  x0: number;
  y0: number;
  density: Float32Array;
  /** 8 grupos de elementos más las marcas (linaje, carbono, hierro). */
  groups: Float32Array[];
  /** Se difunde en cada paso (los dormidos solo cambian por su borde con uno despierto). */
  awake: boolean;
  /** Pasos que aguanta despierto tras tocarlo desde fuera (pintar, una explosión). */
  hold?: number;
  /** Búferes de trabajo de la difusión y de la deriva (se crean al usarlos; no se guardan). */
  next?: Float32Array;
  fx?: Float32Array;
  fy?: Float32Array;
}

export interface GasGrid {
  /**
   * Tamaño del mapa (con bordes): las celdas válidas van de 0 a cols − 1 y de 0 a rows − 1. En el
   * infinito es la zona del principio, y las celdas van de minX a maxX − 1 (y de minY a maxY − 1).
   */
  cols: number;
  rows: number;
  /** Sin bordes (map.infinite). */
  infinite: boolean;
  /** Celdas válidas: [minX, maxX) × [minY, maxY). Con bordes, 0..cols y 0..rows. */
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  /** Lado del trozo en celdas. */
  size: number;
  /** Un trozo vecino que no existe es pared salvo que el borde pase de esta densidad. */
  spawnDensity: number;
  /** Pasos que aguanta despierto un trozo tocado desde fuera. */
  holdSteps: number;
  chunks: Map<number, Chunk>;
  /** Capas que alguna vez han tenido algo (las demás se saltan por rendimiento). */
  active: number[];
  /** El último trozo pedido (casi siempre se pide el mismo varias veces seguidas). */
  last: Chunk | null;
}

export interface GasOptions {
  size: number;
  spawnDensity: number;
  holdSteps: number;
}

/**
 * Gas vacío de un mapa de cols × rows. Con `limit` (el infinito), sin bordes: las celdas llegan
 * hasta `limit` en cada sentido (redondeado a trozos y siempre dentro de lo que admite cellKey).
 */
export function createGas(
  cols: number,
  rows: number,
  opts: GasOptions = baseRules.chunks,
  limit?: number,
): GasGrid {
  const reach = limit === undefined ? 0 : Math.min(KEY_OFFSET - opts.size, Math.floor(limit / opts.size) * opts.size);
  return {
    cols,
    rows,
    infinite: limit !== undefined,
    minX: limit === undefined ? 0 : -reach,
    minY: limit === undefined ? 0 : -reach,
    maxX: limit === undefined ? cols : reach,
    maxY: limit === undefined ? rows : reach,
    size: opts.size,
    spawnDensity: opts.spawnDensity,
    holdSteps: opts.holdSteps,
    chunks: new Map(),
    active: [],
    last: null,
  };
}

export function inBounds(gas: GasGrid, cx: number, cy: number): boolean {
  return cx >= gas.minX && cy >= gas.minY && cx < gas.maxX && cy < gas.maxY;
}

/** El trozo de las coordenadas de trozo (ix, iy), si existe. */
export function chunkAt(gas: GasGrid, ix: number, iy: number): Chunk | undefined {
  const key = cellKey(ix, iy);
  const last = gas.last;
  if (last && last.key === key) return last;
  const c = gas.chunks.get(key);
  if (c) gas.last = c;
  return c;
}

/** Crea el trozo (ix, iy) si no existe (despierto). */
export function ensureChunk(gas: GasGrid, ix: number, iy: number): Chunk {
  const found = chunkAt(gas, ix, iy);
  if (found) return found;
  const n = gas.size * gas.size;
  const c: Chunk = {
    key: cellKey(ix, iy),
    ix,
    iy,
    x0: ix * gas.size,
    y0: iy * gas.size,
    density: new Float32Array(n),
    groups: Array.from({ length: COMPOSITION_LENGTH }, () => new Float32Array(n)),
    awake: true,
  };
  gas.chunks.set(c.key, c);
  gas.last = c;
  return c;
}

/** Borra un trozo (vacío: quien lo llama se asegura). */
export function dropChunk(gas: GasGrid, chunk: Chunk): void {
  gas.chunks.delete(chunk.key);
  if (gas.last === chunk) gas.last = null;
}

/** El trozo se ha tocado desde fuera: se despierta y aguanta `holdSteps` pasos. */
export function holdChunk(gas: GasGrid, c: Chunk): void {
  c.hold = Math.max(c.hold ?? 0, gas.holdSteps);
  c.awake = true;
}

/** Trozo y posición dentro de él de una celda. */
export interface CellRef {
  chunk: Chunk;
  j: number;
}

const ref: CellRef = { chunk: null as unknown as Chunk, j: 0 };

/**
 * El trozo y la posición de la celda `key`, o null si su trozo no existe (y `create` es falso) o
 * la celda está fuera del mapa. Devuelve siempre el mismo objeto: úsalo antes de la siguiente
 * llamada.
 */
export function cellRef(gas: GasGrid, key: number, create = false): CellRef | null {
  const cx = cellX(key);
  const cy = cellY(key);
  if (!inBounds(gas, cx, cy)) return null;
  const s = gas.size;
  const ix = Math.floor(cx / s);
  const iy = Math.floor(cy / s);
  const chunk = create ? ensureChunk(gas, ix, iy) : chunkAt(gas, ix, iy);
  if (!chunk) return null;
  ref.chunk = chunk;
  ref.j = (cy - chunk.y0) * s + (cx - chunk.x0);
  return ref;
}

export function markActive(gas: GasGrid, g: number): void {
  if (!gas.active.includes(g)) {
    gas.active.push(g);
    gas.active.sort((a, b) => a - b);
  }
}

/**
 * Recorre los trozos del mapa (con bordes) en orden de filas, existan o no. En el infinito, los
 * de la zona del principio.
 */
export function forEachChunkSlot(
  gas: GasGrid,
  fn: (ix: number, iy: number, chunk: Chunk | undefined) => void,
): void {
  const s = gas.size;
  const nx = Math.ceil(gas.cols / s);
  const ny = Math.ceil(gas.rows / s);
  for (let iy = 0; iy < ny; iy++) {
    for (let ix = 0; ix < nx; ix++) fn(ix, iy, gas.chunks.get(cellKey(ix, iy)));
  }
}

/** Recuadro de trozos [ix0, ix1] × [iy0, iy1] que cubre las celdas de [x0, x1) × [y0, y1). */
export function chunkRange(
  gas: GasGrid,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
): { ix0: number; iy0: number; ix1: number; iy1: number } {
  const s = gas.size;
  const cx0 = Math.max(gas.minX, Math.floor(x0));
  const cy0 = Math.max(gas.minY, Math.floor(y0));
  const cx1 = Math.min(gas.maxX, Math.ceil(x1)) - 1;
  const cy1 = Math.min(gas.maxY, Math.ceil(y1)) - 1;
  return {
    ix0: Math.floor(cx0 / s),
    iy0: Math.floor(cy0 / s),
    ix1: Math.floor(cx1 / s),
    iy1: Math.floor(cy1 / s),
  };
}

/** Lo que ocupa el gas: el recuadro de celdas de los trozos que existen (null si no hay). */
export function gasExtent(gas: GasGrid): { x0: number; y0: number; x1: number; y1: number } | null {
  let out: { x0: number; y0: number; x1: number; y1: number } | null = null;
  for (const c of gas.chunks.values()) {
    const x1 = c.x0 + gas.size;
    const y1 = c.y0 + gas.size;
    if (!out) out = { x0: c.x0, y0: c.y0, x1, y1 };
    else {
      out.x0 = Math.min(out.x0, c.x0);
      out.y0 = Math.min(out.y0, c.y0);
      out.x1 = Math.max(out.x1, x1);
      out.y1 = Math.max(out.y1, y1);
    }
  }
  return out;
}

/** Una capa (o la densidad, con g = -1) como rejilla plana de cols × rows. */
export function flatLayer(gas: GasGrid, g: number): Float32Array {
  const { cols, rows, size } = gas;
  const out = new Float32Array(cols * rows);
  for (const c of gas.chunks.values()) {
    const src = g < 0 ? c.density : c.groups[g]!;
    for (let ly = 0; ly < size; ly++) {
      const y = c.y0 + ly;
      if (y < 0 || y >= rows) continue;
      for (let lx = 0; lx < size; lx++) {
        const x = c.x0 + lx;
        if (x < 0 || x >= cols) continue;
        out[y * cols + x] = src[ly * size + lx]!;
      }
    }
  }
  return out;
}

/**
 * Pone una capa desde una rejilla plana de cols × rows (crea los trozos donde hay algo) y la marca
 * activa. La densidad se rehace aparte con `rebuildDensity` cuando estén todas las capas.
 */
export function setFlatLayer(gas: GasGrid, g: number, flat: ArrayLike<number>): void {
  const { cols, rows, size } = gas;
  markActive(gas, g);
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const v = flat[y * cols + x] ?? 0;
      if (v === 0) continue;
      const c = ensureChunk(gas, Math.floor(x / size), Math.floor(y / size));
      c.groups[g]![(y - c.y0) * size + (x - c.x0)] = v;
    }
  }
}

/** La densidad de cada trozo como suma de sus grupos (sin las marcas), capa a capa. */
export function rebuildDensity(gas: GasGrid): void {
  for (const c of gas.chunks.values()) {
    c.density.fill(0);
    for (const g of gas.active) {
      if (isMarker(g)) continue;
      const src = c.groups[g]!;
      for (let j = 0; j < src.length; j++) c.density[j]! += src[j]!;
    }
  }
}
