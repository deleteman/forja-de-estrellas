// La superficie en Pixi se hornea por trozos de CHUNK × CHUNK casillas (cada uno, una textura). Aquí
// se calcula a qué trozo va cada casilla y qué trozos hay que volver a hornear comparando la firma
// de cada casilla (tileLooks.ts) con la del horneado anterior. Puro: no importa pixi.js.

export const CHUNK = 32;

/** Trozos a lo ancho y a lo alto. */
export function chunkGrid(cols: number, rows: number): { across: number; down: number } {
  return { across: Math.ceil(cols / CHUNK), down: Math.ceil(rows / CHUNK) };
}

/** Trozo de una casilla. */
export function chunkOf(k: number, cols: number, rows: number): number {
  const i = k % cols;
  const j = Math.floor(k / cols);
  return Math.floor(j / CHUNK) * chunkGrid(cols, rows).across + Math.floor(i / CHUNK);
}

/** Trozos con alguna casilla cuya firma ha cambiado (todos si no había horneado anterior). */
export function dirtyChunks(
  prev: Uint32Array | null,
  next: Uint32Array,
  cols: number,
  rows: number,
): Set<number> {
  const out = new Set<number>();
  const { across, down } = chunkGrid(cols, rows);
  if (!prev || prev.length !== next.length) {
    for (let c = 0; c < across * down; c++) out.add(c);
    return out;
  }
  for (let k = 0; k < next.length; k++) {
    if (prev[k] !== next[k]) out.add(chunkOf(k, cols, rows));
  }
  return out;
}

/** Las casillas de un trozo, fila a fila. */
export function chunkTiles(chunk: number, cols: number, rows: number): number[] {
  const { across } = chunkGrid(cols, rows);
  const ci = chunk % across;
  const cj = Math.floor(chunk / across);
  const out: number[] = [];
  for (let j = cj * CHUNK; j < Math.min(rows, (cj + 1) * CHUNK); j++) {
    for (let i = ci * CHUNK; i < Math.min(cols, (ci + 1) * CHUNK); i++) out.push(j * cols + i);
  }
  return out;
}

/** Parte de las casillas cuya firma ha cambiado (0..1); 1 si no había horneado anterior. */
export function changedShare(prev: Uint32Array | null, next: Uint32Array): number {
  if (!prev || prev.length !== next.length || next.length === 0) return 1;
  let changed = 0;
  for (let k = 0; k < next.length; k++) if (prev[k] !== next[k]) changed++;
  return changed / next.length;
}

/** Firma de cada trozo a partir de la de sus casillas (cambia si cambia alguna). */
export function chunkSigs(sig: Uint32Array, cols: number, rows: number): Uint32Array {
  const { across, down } = chunkGrid(cols, rows);
  const out = new Uint32Array(across * down);
  const h = new Uint32Array(across * down).fill(0x811c9dc5);
  for (let k = 0; k < sig.length; k++) {
    const c = chunkOf(k, cols, rows);
    h[c] = Math.imul(h[c]! ^ sig[k]!, 0x01000193) >>> 0;
  }
  out.set(h);
  return out;
}

/** Lo que se ve: tamaño de la casilla, borde de arriba, columna del borde izquierdo y la pantalla. */
export interface ChunkView {
  cell: number;
  top: number;
  scroll: number;
  viewW: number;
  viewH: number;
}

/** Los trozos que caen en la pantalla (con la vuelta del mapa a lo ancho). */
export function visibleChunks(v: ChunkView, cols: number, rows: number): Set<number> {
  const { across } = chunkGrid(cols, rows);
  const out = new Set<number>();
  const j0 = Math.max(0, Math.floor(-v.top / v.cell));
  const j1 = Math.min(rows - 1, Math.floor((v.viewH - v.top) / v.cell));
  const span = Math.min(cols, Math.ceil(v.viewW / v.cell) + 1);
  const first = Math.floor(v.scroll);
  for (let cj = Math.floor(j0 / CHUNK); cj <= Math.floor(j1 / CHUNK); cj++) {
    for (let n = 0; n <= span; n += 1) {
      const i = (((first + n) % cols) + cols) % cols;
      out.add(cj * across + Math.floor(i / CHUNK));
    }
  }
  return out;
}
