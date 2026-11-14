// Trozos dormidos (fase 8): en cada paso se decide qué trozos de gas se difunden. Están despiertos
// los que se ven (con `chunks.viewMargin` trozos de margen), los que tienen un cuerpo cerca (su
// gas cae hacia él y lo traga) y los que se han tocado hace poco (pintar, explosiones: aguantan
// `chunks.holdSteps` pasos). Como mucho `chunks.maxAwake`: primero los que se ven y luego los más
// cercanos a lo que se mira. Sin nadie mirando (pruebas, mediciones) todo sigue despierto.
// Un trozo que se duerme vacío del todo se borra.
import type { Rules } from '../rules/config';
import type { Body } from './bodies';
import { chunkAt, dropChunk, type Chunk, type GasGrid } from './chunks';

/** Lo que se ve del mapa, en celdas (lo pone el juego desde la cámara). */
export interface Watch {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

function isEmpty(c: Chunk): boolean {
  for (const layer of c.groups) for (let j = 0; j < layer.length; j++) if (layer[j] !== 0) return false;
  return true;
}

interface Candidate {
  chunk: Chunk;
  /** 0 = se ve; 1 = el resto (por cercanía). */
  rank: number;
  dist: number;
}

/** Decide qué trozos se difunden en este paso. */
export function updateChunkSleep(
  gas: GasGrid,
  bodies: readonly Body[],
  watch: Watch | undefined,
  rules: Rules,
): void {
  const all = [...gas.chunks.values()];
  for (const c of all) if ((c.hold ?? 0) > 0) c.hold = c.hold! - 1;
  if (!watch) {
    for (const c of all) c.awake = true;
    return;
  }
  const s = gas.size;
  const cfg = rules.chunks;
  const wanted = new Map<Chunk, Candidate>();
  const cx = (watch.x0 + watch.x1) / 2;
  const cy = (watch.y0 + watch.y1) / 2;
  const distOf = (c: Chunk) => Math.hypot(c.x0 + s / 2 - cx, c.y0 + s / 2 - cy);
  const want = (c: Chunk | undefined, rank: number) => {
    if (!c) return;
    const prev = wanted.get(c);
    if (!prev || rank < prev.rank) wanted.set(c, { chunk: c, rank, dist: distOf(c) });
  };

  // Los que se ven, con margen.
  const m = cfg.viewMargin;
  const ix0 = Math.floor(watch.x0 / s) - m;
  const ix1 = Math.floor(watch.x1 / s) + m;
  const iy0 = Math.floor(watch.y0 / s) - m;
  const iy1 = Math.floor(watch.y1 / s) + m;
  for (const c of all) {
    if (c.ix >= ix0 && c.ix <= ix1 && c.iy >= iy0 && c.iy <= iy1) want(c, 0);
    else if ((c.hold ?? 0) > 0) want(c, 1);
  }
  // Los que tienen un cuerpo cerca: hasta donde llega su deriva o lo que traga.
  const reach = Math.max(rules.gas.driftRadius, rules.gas.accretion.radius) + 1;
  for (const b of bodies) {
    const bx0 = Math.floor((b.x - reach) / s);
    const bx1 = Math.floor((b.x + reach) / s);
    const by0 = Math.floor((b.y - reach) / s);
    const by1 = Math.floor((b.y + reach) / s);
    for (let iy = by0; iy <= by1; iy++) for (let ix = bx0; ix <= bx1; ix++) want(chunkAt(gas, ix, iy), 1);
  }

  const order = [...wanted.values()].sort((a, b) => a.rank - b.rank || a.dist - b.dist);
  const awake = new Set(order.slice(0, cfg.maxAwake).map((o) => o.chunk));
  for (const c of all) {
    const was = c.awake;
    c.awake = awake.has(c);
    if (was && !c.awake && isEmpty(c)) dropChunk(gas, c);
  }
}
