// Lo que rellena el plano de un pueblo después de los edificios (fase 11, hito 2; anexo 2 §3):
// caminos de cada puerta al centro (o a la calle), el suelo pisado alrededor de lo construido con el
// borde irregular, y lo que llena los huecos (árboles, huertos, pozos...: `props` de
// data/buildings.json). Puro: lo llama settlementLayout.ts con su rejilla de subceldas.
import type { SettlementRules } from './config';

/** Qué es cada subcelda del plano. */
export const KIND = {
  out: 0,
  nature: 1,
  ground: 2,
  path: 3,
  street: 4,
  plaza: 5,
  building: 6,
} as const;

/** Las subceldas del plano y qué es cada una (fila a fila, desde la esquina x, y). */
export interface GroundGrid {
  x: number;
  y: number;
  w: number;
  h: number;
  kind: Uint8Array;
}

export interface PropDef {
  id: string;
  label: string;
  from: string;
  to?: string;
  /** Sobre el suelo del pueblo o sobre la hierba. */
  on: 'ground' | 'nature';
  foot: [number, number];
  weight: number;
  max?: number;
  /** Dibujo píxel a píxel ('.' transparente) y el color de cada letra. */
  pixels: string[];
  colors: Record<string, string>;
}

export interface PlacedProp {
  x: number;
  y: number;
  w: number;
  h: number;
  prop: PropDef;
}

/** La rejilla que deja settlementLayout.ts tras poner los edificios. */
export interface SubGridAccess {
  minX: number;
  minY: number;
  W: number;
  H: number;
  buildable: Uint8Array;
  at(x: number, y: number): number;
}

/** Lo ya colocado y cómo se reparte la etapa. */
export interface GroundInput {
  style: 'ring' | 'organic' | 'grid';
  rel: number;
  stage: string;
  stageIds: readonly string[];
  /** Centro del pueblo (subceldas) y cada cuánto va una calle. */
  cx: number;
  cy: number;
  block: number;
  tiles: number;
  buildings: ReadonlyArray<{ x: number; y: number; w: number; h: number }>;
  features: ReadonlyArray<{ x: number; y: number; w: number; h: number }>;
  streets: ReadonlyArray<{ x: number; y: number; w: number; h: number }>;
  props: readonly PropDef[];
  /** Azar propio por subcelda (no mueve el del mundo). */
  hash(x: number, y: number, salt: number): number;
}

/** Lo que sale: qué es cada subcelda y los objetos. */
export interface GroundResult {
  ground: GroundGrid;
  props: PlacedProp[];
}

/** Los objetos de una etapa. */
export function propsFor(
  props: readonly PropDef[],
  stage: string,
  stageIds: readonly string[],
): PropDef[] {
  const at = stageIds.indexOf(stage);
  return props.filter((p) => {
    const from = stageIds.indexOf(p.from);
    const to = p.to ? stageIds.indexOf(p.to) : stageIds.length - 1;
    return at >= 0 && from >= 0 && from <= at && at <= to;
  });
}

const byRel = (list: readonly number[], rel: number) =>
  list[Math.min(Math.max(0, rel), list.length - 1)] ?? 0;

export function settlementGround(
  g: SubGridAccess,
  inp: GroundInput,
  s: SettlementRules,
): GroundResult {
  const { W, H, minX, minY } = g;
  const kind = new Uint8Array(W * H);
  for (let i = 0; i < kind.length; i++) kind[i] = g.buildable[i] ? KIND.nature : KIND.out;
  const kindAt = (x: number, y: number) => {
    const i = g.at(x, y);
    return i < 0 ? KIND.out : kind[i]!;
  };
  const mark = (r: { x: number; y: number; w: number; h: number }, k: number) => {
    for (let y = r.y; y < r.y + r.h; y++) {
      for (let x = r.x; x < r.x + r.w; x++) {
        const i = g.at(x, y);
        if (i >= 0 && kind[i] !== KIND.out) kind[i] = k;
      }
    }
  };
  inp.streets.forEach((r) => mark(r, KIND.street));
  inp.features.forEach((r) => mark(r, KIND.plaza));
  inp.buildings.forEach((r) => mark(r, KIND.building));

  // Caminos: de la puerta de cada edificio (debajo del centro de su pie) hacia el centro o la calle;
  // el primero que llega a otro camino se une a él. Los más cercanos al centro, primero.
  const order = [...inp.buildings].sort(
    (a, b) =>
      Math.hypot(a.x + a.w / 2 - inp.cx, a.y + a.h - inp.cy) -
      Math.hypot(b.x + b.w / 2 - inp.cx, b.y + b.h - inp.cy),
  );
  const free = (x: number, y: number) => {
    const k = kindAt(x, y);
    return k === KIND.nature || k === KIND.ground;
  };
  const center = inp.features.length === 0;
  const arrived = (x: number, y: number) => {
    const k = kindAt(x, y);
    if (k === KIND.plaza || k === KIND.street || k === KIND.path) return true;
    return center && Math.abs(x + 0.5 - inp.cx) <= 1 && Math.abs(y + 0.5 - inp.cy) <= 1;
  };
  const limit = W + H;
  for (const b of order) {
    const dx0 = b.x + Math.floor(b.w / 2);
    const dy0 = b.y + b.h;
    if (!free(dx0, dy0)) continue;
    // En cuadrícula se baja recto hasta la calle; si no, hacia el centro.
    const tx = inp.style === 'grid' ? dx0 : inp.cx;
    const ty = inp.style === 'grid' ? dy0 + inp.block : inp.cy;
    const steps: Array<[number, number]> = [[dx0, dy0]];
    let x = dx0;
    let y = dy0;
    let joined = arrived(x, y);
    for (let n = 0; n < limit && !joined; n++) {
      const sx = Math.sign(Math.round(tx - 0.5) - x);
      const sy = Math.sign(Math.round(ty - 0.5) - y);
      const first: Array<[number, number]> =
        Math.abs(tx - x) >= Math.abs(ty - y)
          ? [
              [sx, 0],
              [0, sy],
            ]
          : [
              [0, sy],
              [sx, 0],
            ];
      const next = first.find(
        ([mx, my]) => (mx !== 0 || my !== 0) && (arrived(x + mx, y + my) || free(x + mx, y + my)),
      );
      if (!next) break;
      x += next[0];
      y += next[1];
      joined = arrived(x, y);
      if (!joined) steps.push([x, y]);
    }
    // Un camino que no llega a nada no se pinta.
    if (!joined) continue;
    for (const [px, py] of steps) kind[g.at(px, py)] = KIND.path;
  }

  // El suelo pisado: la hierba a `groundReach` (con el borde irregular) de lo construido.
  const reach = byRel(s.groundReach, inp.rel);
  const dist = new Float32Array(W * H).fill(Infinity);
  const queue: number[] = [];
  for (let i = 0; i < kind.length; i++) {
    if (kind[i]! >= KIND.path) {
      dist[i] = 0;
      queue.push(i);
    }
  }
  for (let q = 0; q < queue.length; q++) {
    const i = queue[q]!;
    const d = dist[i]! + 1;
    if (d > reach + s.groundRough * reach) continue;
    const x = i % W;
    const y = Math.floor(i / W);
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const j = ny * W + nx;
        if (kind[j] === KIND.out || dist[j]! <= d) continue;
        dist[j] = d;
        queue.push(j);
      }
    }
  }
  for (let i = 0; i < kind.length; i++) {
    if (kind[i] !== KIND.nature) continue;
    const x = minX + (i % W);
    const y = minY + Math.floor(i / W);
    const edge = reach * (1 - s.groundRough / 2 + s.groundRough * inp.hash(x, y, 0x9a0));
    if (dist[i]! <= edge) kind[i] = KIND.ground;
  }

  // Lo que llena los huecos, por pesos, sobre su suelo y sin pisarse.
  const props: PlacedProp[] = [];
  const pool = propsFor(inp.props, inp.stage, inp.stageIds);
  const target = Math.round(byRel(s.propsPerTile, inp.rel) * inp.tiles);
  if (pool.length > 0 && target > 0) {
    const taken = new Uint8Array(W * H);
    const fits = (x: number, y: number, p: PropDef) => {
      const want = p.on === 'ground' ? KIND.ground : KIND.nature;
      for (let j = y; j < y + p.foot[1]; j++) {
        for (let i = x; i < x + p.foot[0]; i++) {
          const n = g.at(i, j);
          if (n < 0 || kind[n] !== want || taken[n]) return false;
        }
      }
      return true;
    };
    const spots: Array<[number, number, number]> = [];
    for (let i = 0; i < kind.length; i++) {
      if (kind[i] !== KIND.ground && kind[i] !== KIND.nature) continue;
      const x = minX + (i % W);
      const y = minY + Math.floor(i / W);
      spots.push([x, y, inp.hash(x, y, 0x70b)]);
    }
    spots.sort((a, b) => a[2] - b[2]);
    const count = new Map<string, number>();
    let n = 0;
    for (const [x, y] of spots) {
      if (props.length >= target) break;
      const open = pool.filter((p) => (count.get(p.id) ?? 0) < (p.max ?? Infinity));
      const fitting = open.filter((p) => fits(x, y, p));
      if (fitting.length === 0) continue;
      const total = fitting.reduce((a, p) => a + p.weight, 0);
      let r = inp.hash(n++, props.length, 0x9e1) * total;
      const p = fitting.find((f) => (r -= f.weight) < 0) ?? fitting[fitting.length - 1]!;
      for (let j = y; j < y + p.foot[1]; j++) {
        for (let i = x; i < x + p.foot[0]; i++) taken[g.at(i, j)] = 1;
      }
      count.set(p.id, (count.get(p.id) ?? 0) + 1);
      props.push({ x, y, w: p.foot[0], h: p.foot[1], prop: p });
    }
  }
  return { ground: { x: minX, y: minY, w: W, h: H, kind }, props };
}
