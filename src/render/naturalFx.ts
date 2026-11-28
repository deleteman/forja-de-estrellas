// Lo que se ve en la superficie que se mira de las catástrofes que pasan solas (fase 9, anexo 1
// § 5): el supervolcán (fuente de lava, columna de ceniza y velo que oscurece el mapa), el
// meteorito o asteroide del cinturón (cae y, si es en el mar, levanta una ola), el deshielo brusco
// (la marea avanza en un segundo por la costa nueva) y el bombardeo temprano (meteoritos que caen
// mientras dura). Solo dibuja; qué se enseña lo decide SurfaceFx al mirar la historia. Todo corre
// en segundos reales y lo del bombardeo sale del reloj y la semilla: no se guarda nada.
import { DISASTERS } from '../rules/naturalDisasters';
import { hashSeed, seededRandom } from '../rules/names';
import { neighbors } from '../rules/surface';
import type { PixelCtx } from './painter';
import { VIEW_H, VIEW_W } from './screen';
import { wrapCols } from './surfaceLayout';

/** Segundos de la erupción y de la ceniza (el GDD: «oscurece el mapa 3 segundos»). */
export const ERUPT_SECONDS = 3;
export const ASH_SECONDS = 3;
/** Parte de la ceniza en que el velo está entero antes de aclararse. */
const ASH_HOLD = 0.6;
const ASH_ALPHA = 0.55;
/** Lo que tarda en caer un meteorito y lo que dura la ola que levanta en el mar. */
export const FALL_SECONDS = 0.5;
export const WAVE_SECONDS = 2.5;
/** El deshielo brusco: la marea cruza la costa nueva en TIDE_SECONDS y su espuma se apaga. */
export const TIDE_SECONDS = 1;
export const FOAM_SECONDS = 0.8;
/** Bombardeo: cada cuánto cae un meteorito y cuánto dura cada uno (caída, destello y mancha). */
export const HIT_EVERY = 0.3;
export const HIT_SECONDS = 0.9;
const HIT_SALT = 0xb0b;

/** Dónde se dibuja el mapa (para situar lo que pasa en una casilla). */
export interface FxFrame {
  top: number;
  cell: number;
  cols: number;
  scroll: number;
  mapW: number;
  /** Filas del mapa (para el velo de ceniza); sin ellas, hasta abajo de la pantalla. */
  rows?: number;
}

/** Un disco de píxeles. */
export function disc(ctx: PixelCtx, cx: number, cy: number, r: number, color: string): void {
  ctx.fillStyle = color;
  const rr = Math.max(0.5, r);
  for (let dy = -Math.floor(rr); dy <= Math.floor(rr); dy++) {
    const w = Math.floor(Math.sqrt(rr * rr - dy * dy));
    ctx.fillRect(Math.round(cx - w), Math.round(cy + dy), 2 * w + 1, 1);
  }
}

/**
 * Centros en pantalla de una casilla: el mapa da la vuelta, así que puede verse más de una vez.
 * `margin` (px) deja pasar las copias que se salen un poco por los lados (efectos grandes).
 */
export function tileCenters(f: FxFrame, tile: number, margin = 0): Array<[number, number]> {
  const i = tile % f.cols;
  const j = Math.floor(tile / f.cols);
  const cy = f.top + j * f.cell + f.cell / 2;
  const x0 = wrapCols(i - f.scroll, f.cols) * f.cell + f.cell / 2 - f.mapW;
  const out: Array<[number, number]> = [];
  for (let x = x0; x < VIEW_W + margin; x += f.mapW) {
    if (x >= -margin) out.push([x, cy]);
  }
  return out;
}

/** La casilla bajo un punto de la pantalla (−1 si cae fuera del mapa). */
export function tileAtScreen(f: FxFrame, rows: number, x: number, y: number): number {
  const j = Math.floor((y - f.top) / f.cell);
  if (j < 0 || j >= rows) return -1;
  const i = wrapCols(Math.floor(x / f.cell) + f.scroll, f.cols);
  return j * f.cols + i;
}

/** La costa nueva de un deshielo: cada casilla con su paso desde el mar de antes. */
export interface Flood {
  tiles: number[];
  steps: number[];
  maxStep: number;
}

/**
 * Las casillas que eran tierra y ahora son mar, ordenadas por lo lejos que quedan del mar de
 * antes (pasos de casilla en casilla por la costa nueva): así la marea avanza desde la orilla.
 * Las que no se tocan con el mar de antes (un lago nuevo) entran las últimas.
 */
export function floodOrder(
  before: ArrayLike<number>,
  after: ArrayLike<number>,
  cols: number,
  rows: number,
): Flood {
  const step = new Int32Array(after.length).fill(-1);
  let queue: number[] = [];
  for (let k = 0; k < after.length; k++) {
    if (before[k]! < 0) queue.push(k);
  }
  const tiles: number[] = [];
  const steps: number[] = [];
  let depth = 0;
  while (queue.length > 0) {
    depth++;
    const next: number[] = [];
    for (const k of queue) {
      for (const nb of neighbors(k, cols, rows)) {
        if (step[nb] !== -1 || before[nb]! < 0 || after[nb]! >= 0) continue;
        step[nb] = depth;
        tiles.push(nb);
        steps.push(depth);
        next.push(nb);
      }
    }
    queue = next;
  }
  let maxStep = steps.length > 0 ? steps[steps.length - 1]! : 0;
  const lonely: number[] = [];
  for (let k = 0; k < after.length; k++) {
    if (step[k] === -1 && before[k]! >= 0 && after[k]! < 0) lonely.push(k);
  }
  if (lonely.length > 0) maxStep++;
  for (const k of lonely) {
    tiles.push(k);
    steps.push(maxStep);
  }
  return { tiles, steps, maxStep };
}

/** Cuándo (segundos desde el deshielo) llega la marea a la casilla del paso `step`. */
export function tideDelay(step: number, maxStep: number): number {
  return maxStep <= 1 ? 0 : ((step - 1) / (maxStep - 1)) * TIDE_SECONDS;
}

/** Un meteorito del bombardeo: su casilla y por dónde va (0–1). */
export interface Hit {
  tile: number;
  t: number;
}

/** Los meteoritos del bombardeo que se ven en `clock`: salen del reloj y la semilla, sin azar. */
export function bombardmentHits(seed: number, clock: number, tiles: number): Hit[] {
  const out: Hit[] = [];
  const first = Math.floor((clock - HIT_SECONDS) / HIT_EVERY) + 1;
  const last = Math.floor(clock / HIT_EVERY);
  for (let n = first; n <= last; n++) {
    const t = (clock - n * HIT_EVERY) / HIT_SECONDS;
    if (t < 0 || t >= 1) continue;
    const random = seededRandom(hashSeed(seed, n, HIT_SALT));
    out.push({ tile: Math.floor(random() * tiles), t });
  }
  return out;
}

/** Un meteorito que cae en diagonal hasta (cx, cy): cabeza al rojo y estela que se apaga. */
function drawFall(ctx: PixelCtx, cx: number, cy: number, c: number, k: number): void {
  const fromX = cx + c * 3;
  const fromY = cy - c * 5;
  const hx = fromX + (cx - fromX) * k;
  const hy = fromY + (cy - fromY) * k;
  for (let s = 4; s >= 1; s--) {
    const back = s * 0.06;
    ctx.globalAlpha = 0.8 - s * 0.15;
    ctx.fillStyle = s > 2 ? '#ff6a2a' : '#ffb060';
    ctx.fillRect(
      Math.round(hx + (fromX - cx) * back),
      Math.round(hy + (fromY - cy) * back),
      1,
      1,
    );
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#fff1d0';
  ctx.fillRect(Math.round(hx) - 1, Math.round(hy) - 1, 2, 2);
}

/** Supervolcán: lava que salta y cae, columna de ceniza que sube y se abre. `t` de 0 a 1. */
export function drawEruption(
  ctx: PixelCtx,
  f: FxFrame,
  tile: number,
  t: number,
  clock: number,
): void {
  if (t < 0 || t >= 1) return;
  const c = Math.max(f.cell, 6);
  for (const [cx, cy] of tileCenters(f, tile, c * 4)) {
    // La columna: un tallo gris que sube y una nube ancha arriba, cada vez más oscura.
    const rise = c * (1 + 4 * Math.min(1, t * 2));
    ctx.globalAlpha = Math.max(0, 0.85 * (1 - t));
    ctx.fillStyle = '#5a524a';
    ctx.fillRect(Math.round(cx - c * 0.35), Math.round(cy - rise), Math.round(c * 0.7), Math.round(rise));
    disc(ctx, cx, cy - rise, c * (0.9 + 1.6 * Math.min(1, t * 1.5)), '#6a6058');
    disc(ctx, cx - c * 0.6, cy - rise + c * 0.2, c * (0.6 + Math.min(1, t * 1.5)), '#4a443e');
    // Lava a borbotones: cada chispa sube en parábola y cae, de amarillo a rojo.
    if (t < 0.75) {
      ctx.globalAlpha = 1 - t / 0.75;
      for (let k = 0; k < 14; k++) {
        const s = (clock * 1.3 + k / 14) % 1;
        const side = ((k * 7) % 11) / 5 - 1;
        const x = cx + side * c * 1.4 * s;
        const y = cy - c * 2.6 * (s - s * s) * 2;
        ctx.fillStyle = s < 0.35 ? '#fff0a0' : s < 0.7 ? '#ff9a3a' : '#ff4a1a';
        ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
      }
      disc(ctx, cx, cy, c * 0.5, '#ff6a2a');
    }
  }
  ctx.globalAlpha = 1;
}

/** El velo de ceniza que oscurece todo el mapa; se aclara al final. `t` de 0 a 1. */
export function ashAlpha(t: number): number {
  if (t < 0 || t >= 1) return 0;
  return t < ASH_HOLD ? ASH_ALPHA : ASH_ALPHA * (1 - (t - ASH_HOLD) / (1 - ASH_HOLD));
}

export function drawAsh(ctx: PixelCtx, f: FxFrame, t: number): void {
  const a = ashAlpha(t);
  if (a <= 0) return;
  const h = f.rows !== undefined ? f.rows * f.cell : VIEW_H - f.top;
  ctx.globalAlpha = a;
  ctx.fillStyle = '#2a2420';
  ctx.fillRect(0, f.top, VIEW_W, h);
  ctx.globalAlpha = 1;
}

/**
 * Un meteorito o un asteroide del cinturón: cae, destella y, si cayó en el mar (`rel`, el mapa de
 * antes del golpe), una ola de espuma se abre hasta `beltImpact.waveRadius` casillas por el agua.
 */
export function drawStrike(
  ctx: PixelCtx,
  f: FxFrame,
  rows: number,
  tile: number,
  elapsed: number,
  wave: boolean,
  rel: ArrayLike<number> | null,
): void {
  const c = Math.max(f.cell, 6);
  const reach = DISASTERS.beltImpact.waveRadius * f.cell;
  for (const [cx, cy] of tileCenters(f, tile, reach)) {
    if (elapsed < FALL_SECONDS) {
      drawFall(ctx, cx, cy, c, elapsed / FALL_SECONDS);
      continue;
    }
    const after = elapsed - FALL_SECONDS;
    if (after < 0.3) {
      ctx.globalAlpha = 1 - after / 0.3;
      disc(ctx, cx, cy, c * (0.6 + after * 5), '#fff0a0');
    }
    if (!wave || after >= WAVE_SECONDS) continue;
    const k = after / WAVE_SECONDS;
    const radius = reach * k;
    const n = Math.max(12, Math.round(radius * 1.5));
    ctx.globalAlpha = 0.9 * (1 - k);
    ctx.fillStyle = '#e8f6ff';
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const x = cx + Math.cos(a) * radius;
      const y = cy + Math.sin(a) * radius;
      const under = tileAtScreen(f, rows, x, y);
      if (under < 0 || (rel && rel[under]! >= 0)) continue;
      ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
    }
  }
  ctx.globalAlpha = 1;
}

/** El deshielo brusco: la espuma recorre la costa nueva desde el mar de antes y se apaga. */
export function drawFlood(ctx: PixelCtx, f: FxFrame, flood: Flood, elapsed: number): void {
  const inset = Math.max(0, Math.round(f.cell / 6));
  for (let n = 0; n < flood.tiles.length; n++) {
    const local = elapsed - tideDelay(flood.steps[n]!, flood.maxStep);
    if (local < 0 || local >= FOAM_SECONDS) continue;
    ctx.globalAlpha = 0.85 * (1 - local / FOAM_SECONDS);
    ctx.fillStyle = local < 0.15 ? '#ffffff' : '#bfe6ff';
    for (const [cx, cy] of tileCenters(f, flood.tiles[n]!)) {
      const x = Math.round(cx - f.cell / 2) + inset;
      const y = Math.round(cy - f.cell / 2) + inset;
      ctx.fillRect(x, y, Math.max(1, f.cell - 2 * inset), Math.max(1, f.cell - 2 * inset));
    }
  }
  ctx.globalAlpha = 1;
}

/** Bombardeo temprano: meteoritos que caen sin parar; cada uno deja una mancha que se apaga. */
export function drawBombardment(
  ctx: PixelCtx,
  f: FxFrame,
  rows: number,
  seed: number,
  clock: number,
): void {
  const c = Math.max(f.cell, 4);
  for (const hit of bombardmentHits(seed, clock, f.cols * rows)) {
    const fall = 0.35;
    for (const [cx, cy] of tileCenters(f, hit.tile, c * 3)) {
      if (hit.t < fall) {
        drawFall(ctx, cx, cy, c * 0.6, hit.t / fall);
        continue;
      }
      const k = (hit.t - fall) / (1 - fall);
      if (k < 0.25) {
        ctx.globalAlpha = 1 - k / 0.25;
        disc(ctx, cx, cy, c * (0.4 + k * 2), '#ffd080');
      }
      ctx.globalAlpha = 0.7 * (1 - k);
      disc(ctx, cx, cy, c * 0.45, '#3a2a20');
    }
  }
  ctx.globalAlpha = 1;
}
