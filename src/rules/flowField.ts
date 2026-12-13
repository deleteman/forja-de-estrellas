// Campos de flujo de los pueblos (fase 11, hito 4; anexo 2 §5): sobre la rejilla fina del plano,
// lo que cuesta llegar a un destino desde cada subcelda (Dijkstra desde todas sus subceldas a la
// vez). Los caminos, las calles y la plaza son lo más barato; la hierba, lo más caro; los edificios,
// los objetos y lo que no es del pueblo (agua, fuera) están cerrados. Puro; costes en
// rules.surface.people.costs.
import type { PeopleRules } from './config';
import { KIND, type GroundGrid, type PlacedProp } from './settlementGround';

/** Lo que cuesta pisar cada subcelda (Infinity: cerrada), fila a fila como el GroundGrid. */
export interface WalkGrid {
  /** Esquina en subceldas del plano y tamaño (los del GroundGrid). */
  x: number;
  y: number;
  w: number;
  h: number;
  cost: Float32Array;
}

/** Lo que cuesta pisar cada tipo de subcelda. */
export function kindCost(kind: number, costs: PeopleRules['costs']): number {
  switch (kind) {
    case KIND.nature:
      return costs.nature;
    case KIND.ground:
      return costs.ground;
    case KIND.path:
      return costs.path;
    case KIND.street:
      return costs.street;
    case KIND.plaza:
      return costs.plaza;
    default:
      return Infinity;
  }
}

/** La rejilla para andar de un plano: su suelo con los objetos (árbol, pozo) cerrados. */
export function walkGrid(
  ground: GroundGrid,
  props: readonly PlacedProp[],
  costs: PeopleRules['costs'],
): WalkGrid {
  const cost = new Float32Array(ground.w * ground.h);
  for (let i = 0; i < cost.length; i++) cost[i] = kindCost(ground.kind[i]!, costs);
  for (const p of props) {
    for (let y = p.y; y < p.y + p.h; y++) {
      for (let x = p.x; x < p.x + p.w; x++) {
        const lx = x - ground.x;
        const ly = y - ground.y;
        if (lx >= 0 && ly >= 0 && lx < ground.w && ly < ground.h) cost[ly * ground.w + lx] = Infinity;
      }
    }
  }
  return { x: ground.x, y: ground.y, w: ground.w, h: ground.h, cost };
}

/** ¿Se puede pisar la subcelda i? */
export function walkable(walk: WalkGrid, i: number): boolean {
  return i >= 0 && i < walk.cost.length && Number.isFinite(walk.cost[i]!);
}

const DIRS: ReadonlyArray<readonly [number, number, number]> = [
  [1, 0, 1],
  [-1, 0, 1],
  [0, 1, 1],
  [0, -1, 1],
  [1, 1, Math.SQRT2],
  [-1, 1, Math.SQRT2],
  [1, -1, Math.SQRT2],
  [-1, -1, Math.SQRT2],
];

/**
 * Las vecinas pisables de i (8 direcciones; en diagonal solo si las dos de los lados también se
 * pisan, para no colarse por una esquina) con lo que cuesta ir: la media de las dos subceldas.
 */
export function neighbors(walk: WalkGrid, i: number, out: Array<[number, number]> = []) {
  out.length = 0;
  const { w, h, cost } = walk;
  const x = i % w;
  const y = (i - x) / w;
  for (const [dx, dy, len] of DIRS) {
    const nx = x + dx;
    const ny = y + dy;
    if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
    const j = ny * w + nx;
    if (!Number.isFinite(cost[j]!)) continue;
    if (dx !== 0 && dy !== 0) {
      if (!Number.isFinite(cost[y * w + nx]!) || !Number.isFinite(cost[ny * w + x]!)) continue;
    }
    out.push([j, (len * (cost[i]! + cost[j]!)) / 2]);
  }
  return out;
}

/**
 * El campo de flujo hacia `sources` (índices de la rejilla): lo que cuesta llegar a la más
 * cercana desde cada subcelda (0 en ellas, Infinity si no se llega).
 */
export function flowField(walk: WalkGrid, sources: readonly number[]): Float64Array {
  const dist = new Float64Array(walk.cost.length).fill(Infinity);
  const heap = new MinHeap();
  for (const s of sources) {
    if (!walkable(walk, s) || dist[s] === 0) continue;
    dist[s] = 0;
    heap.push(s, 0);
  }
  const near: Array<[number, number]> = [];
  while (heap.size > 0) {
    const [i, d] = heap.pop();
    if (d > dist[i]!) continue;
    for (const [j, c] of neighbors(walk, i, near)) {
      const nd = d + c;
      if (nd < dist[j]!) {
        dist[j] = nd;
        heap.push(j, nd);
      }
    }
  }
  return dist;
}

/** Las vecinas de i que bajan por el campo, de la que más baja a la que menos. */
export function downhill(walk: WalkGrid, field: Float64Array, i: number): number[] {
  const here = field[i]!;
  return neighbors(walk, i)
    .map(([j]) => j)
    .filter((j) => field[j]! < here)
    .sort((a, b) => field[a]! - field[b]! || a - b);
}

/** Montón binario de (índice, coste) para Dijkstra. */
class MinHeap {
  private ids: number[] = [];
  private keys: number[] = [];
  get size(): number {
    return this.ids.length;
  }
  push(id: number, key: number): void {
    const { ids, keys } = this;
    let n = ids.length;
    ids.push(id);
    keys.push(key);
    while (n > 0) {
      const p = (n - 1) >> 1;
      if (keys[p]! <= key) break;
      ids[n] = ids[p]!;
      keys[n] = keys[p]!;
      n = p;
    }
    ids[n] = id;
    keys[n] = key;
  }
  pop(): [number, number] {
    const { ids, keys } = this;
    const top: [number, number] = [ids[0]!, keys[0]!];
    const id = ids.pop()!;
    const key = keys.pop()!;
    const len = ids.length;
    if (len > 0) {
      let n = 0;
      for (;;) {
        const l = 2 * n + 1;
        if (l >= len) break;
        const r = l + 1;
        const c = r < len && keys[r]! < keys[l]! ? r : l;
        if (keys[c]! >= key) break;
        ids[n] = ids[c]!;
        keys[n] = keys[c]!;
        n = c;
      }
      ids[n] = id;
      keys[n] = key;
    }
    return top;
  }
}
