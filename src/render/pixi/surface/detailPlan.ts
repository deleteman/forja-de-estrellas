// El suelo a 48 px se hornea solo donde se mira (fase 11): trozos pequeños de lod.detail.chunk
// casillas, como mucho perFrame por fotograma y maxChunks guardados (el mapa entero a 48 px no cabe
// en la GPU de un móvil). Aquí, las cuentas puras: cuánto se ve la capa, qué trozos caen en la
// pantalla (el mapa da la vuelta a lo ancho), la firma de cada trozo y qué hornear o soltar.
// Lo usa DetailChunks.ts. Puro: no importa pixi.js.
import type { SurfaceLod } from '../../../rules/config';

type Detail = SurfaceLod['detail'];

/** Cuánto se ve el suelo a 48 px con casillas de `cell` píxeles: 0 hasta fadeFrom, 1 desde from. */
export function detailAlpha(cell: number, d: Detail): number {
  if (cell >= d.from) return 1;
  if (cell <= d.fadeFrom) return 0;
  return (cell - d.fadeFrom) / Math.max(1e-6, d.from - d.fadeFrom);
}

export function detailGrid(cols: number, rows: number, size: number) {
  return { across: Math.ceil(cols / size), down: Math.ceil(rows / size) };
}

/** Las casillas de un trozo, fila a fila. */
export function detailCells(chunk: number, cols: number, rows: number, size: number): number[] {
  const { across } = detailGrid(cols, rows, size);
  const ci = chunk % across;
  const cj = Math.floor(chunk / across);
  const out: number[] = [];
  for (let j = cj * size; j < Math.min(rows, (cj + 1) * size); j++) {
    for (let i = ci * size; i < Math.min(cols, (ci + 1) * size); i++) out.push(j * cols + i);
  }
  return out;
}

/** Firma de cada trozo a partir de la de sus casillas (tileLooks `sig`). */
export function detailSigs(sig: Uint32Array, cols: number, rows: number, size: number): Uint32Array {
  const { across, down } = detailGrid(cols, rows, size);
  const out = new Uint32Array(across * down);
  for (let c = 0; c < out.length; c++) {
    let h = 0x811c9dc5;
    for (const k of detailCells(c, cols, rows, size)) {
      h ^= sig[k]!;
      h = Math.imul(h, 0x01000193);
    }
    out[c] = h >>> 0;
  }
  return out;
}

export interface DetailView {
  cell: number;
  top: number;
  scroll: number;
  viewW: number;
  viewH: number;
}

/** Un trozo en pantalla (con la vuelta, el mismo trozo puede salir dos veces). */
export interface DetailSpot {
  chunk: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Los trozos que caen en la pantalla y dónde van. Cada borde se redondea una sola vez (igual que
 * placeChunks), así dos trozos vecinos se tocan sin rendija.
 */
export function visibleDetail(v: DetailView, cols: number, rows: number, size: number): DetailSpot[] {
  const { across, down } = detailGrid(cols, rows, size);
  const mapW = cols * v.cell;
  const x0 = -(((v.scroll % cols) + cols) % cols) * v.cell;
  const copies = Math.ceil((v.viewW - x0) / mapW);
  const edgeX = (copy: number, ci: number) =>
    Math.round(x0 + copy * mapW + Math.min(cols, ci * size) * v.cell);
  const edgeY = (cj: number) => Math.round(v.top + Math.min(rows, cj * size) * v.cell);
  const out: DetailSpot[] = [];
  for (let cj = 0; cj < down; cj++) {
    const y = edgeY(cj);
    const y1 = edgeY(cj + 1);
    if (y1 <= 0 || y >= v.viewH) continue;
    for (let copy = 0; copy < copies; copy++) {
      for (let ci = 0; ci < across; ci++) {
        const x = edgeX(copy, ci);
        const x1 = edgeX(copy, ci + 1);
        if (x1 <= 0 || x >= v.viewW) continue;
        out.push({ chunk: cj * across + ci, x, y, w: x1 - x, h: y1 - y });
      }
    }
  }
  return out;
}

/** Lo que se sabe de un trozo ya horneado. */
export interface BakedDetail {
  sig: number;
  /** Último fotograma en que se vio. */
  used: number;
}

export interface DetailPlan {
  /** Si se ven más trozos de los que caben, la capa no se pinta (queda la de 16 px). */
  show: boolean;
  /** Trozos que hornear en este fotograma: primero los que faltan, luego los viejos. */
  bake: number[];
  /** Trozos que soltar: los menos usados que no se ven, hasta quedar en maxChunks. */
  evict: number[];
}

export function planDetail(
  visible: readonly number[],
  baked: ReadonlyMap<number, BakedDetail>,
  sigs: Uint32Array,
  d: Detail,
): DetailPlan {
  const seen = new Set(visible);
  if (seen.size > d.maxChunks) return { show: false, bake: [], evict: [] };
  const missing: number[] = [];
  const stale: number[] = [];
  for (const c of seen) {
    const b = baked.get(c);
    if (!b) missing.push(c);
    else if (b.sig !== sigs[c]) stale.push(c);
  }
  const bake = [...missing, ...stale].slice(0, Math.max(0, d.perFrame));
  const kept = baked.size + bake.filter((c) => !baked.has(c)).length;
  const evict = [...baked.entries()]
    .filter(([c]) => !seen.has(c))
    .sort((a, b) => a[1].used - b[1].used)
    .slice(0, Math.max(0, kept - d.maxChunks))
    .map(([c]) => c);
  return { show: true, bake, evict };
}
