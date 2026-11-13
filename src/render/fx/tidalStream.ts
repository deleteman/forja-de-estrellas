// Una estrella desgarrada por un agujero negro, vista en segundos reales: se estira en lágrima
// hacia el agujero y se encoge, un chorro de su color cae en espiral calentándose (naranja y luego
// blanco) y el gas que gira alrededor del agujero brilla mientras se la come. Solo se ve: la
// simulación ya la quitó al llegar el evento. Las cuentas son puras (streamPoints, starLeft).
import type { Camera } from '../camera';
import type { Painter } from '../painter';

export interface StreamSpec {
  /** El agujero negro. */
  x: number;
  y: number;
  /** Dónde estaba la estrella. */
  fromX: number;
  fromY: number;
  /** Color y radio (en celdas) de la estrella. */
  color: string;
  radius: number;
  /** +1 o -1: hacia dónde gira la espiral. */
  spin: number;
  duration: number;
}

/** Segundos que dura el desgarro. */
export const STREAM_SECONDS = 2.2;
/** Puntos del chorro. */
export const STREAM_POINTS = 70;
/** Retraso de la cola respecto a la cabeza (fracción de la animación). */
const SPREAD = 0.55;
/** Vueltas que da el chorro antes de caer. */
const TURNS = 1.25;
const HOT = ['#ffb060', '#ff7a4a'];
const WHITE = '#ffe0b0';

export interface StreamPoint {
  x: number;
  y: number;
  /** 0 recién arrancado de la estrella, 1 cayendo en el agujero. */
  heat: number;
}

/**
 * Los puntos del chorro a la fracción `k` (0..1) de la animación, en celdas. Cada punto sale de
 * la estrella con un retraso (la cabeza primero) y cae en espiral; al final no queda ninguno.
 */
export function streamPoints(s: StreamSpec, k: number, n = STREAM_POINTS): StreamPoint[] {
  const dx = s.fromX - s.x;
  const dy = s.fromY - s.y;
  const r0 = Math.hypot(dx, dy);
  const a0 = Math.atan2(dy, dx);
  const out: StreamPoint[] = [];
  for (let i = 0; i < n; i++) {
    const f = n > 1 ? i / (n - 1) : 1;
    const u = Math.min(1, Math.max(0, k * (1 + SPREAD) - (1 - f) * SPREAD));
    if (u <= 0 || u >= 1) continue;
    const r = r0 * Math.pow(1 - u, 1.5);
    const a = a0 + s.spin * TURNS * 2 * Math.PI * Math.pow(u, 1.3);
    out.push({ x: s.x + Math.cos(a) * r, y: s.y + Math.sin(a) * r, heat: u });
  }
  return out;
}

/** Cuánta estrella queda sin arrancar (1 al empezar, 0 cuando ya es todo chorro). */
export function starLeft(k: number): number {
  return Math.max(0, 1 - (k * (1 + SPREAD)) / SPREAD);
}

function heatColor(color: string, heat: number): string {
  if (heat < 0.45) return color;
  if (heat < 0.85) return HOT[Math.floor(heat * 10) % HOT.length]!;
  return WHITE;
}

export function drawTidalStream(
  p: Painter,
  camera: Pick<Camera, 'toScreen' | 'cellPx'>,
  s: StreamSpec,
  t: number,
): void {
  const k = Math.min(1, t / s.duration);
  const [hx, hy] = camera.toScreen(s.x, s.y);
  const [sx, sy] = camera.toScreen(s.fromX, s.fromY);
  // La estrella se estira en lágrima hacia el agujero y se encoge según se la llevan.
  const left = starLeft(k);
  if (left > 0) {
    const d = Math.max(1, Math.hypot(hx - sx, hy - sy));
    const ux = (hx - sx) / d;
    const uy = (hy - sy) / d;
    const rPx = Math.max(1, s.radius * camera.cellPx);
    const stretch = rPx * (0.6 + 2.5 * (1 - left));
    for (let j = 0; j < 4; j++) {
      const radiusPx = Math.max(0.5, rPx * Math.sqrt(left) * (1 - j * 0.22));
      const spec = { color: s.color, radiusPx, light: 0.5, haloScale: 1.4 };
      p.star(spec, Math.round(sx + ux * stretch * j), Math.round(sy + uy * stretch * j));
    }
  }
  p.layer('glow');
  for (const q of streamPoints(s, k)) {
    const [px, py] = camera.toScreen(q.x, q.y);
    const size = q.heat < 0.3 ? 2 : 1;
    p.rect(
      Math.round(px),
      Math.round(py),
      size,
      size,
      heatColor(s.color, q.heat),
      1 - q.heat * 0.4,
    );
  }
  // El gas que gira alrededor del agujero se enciende mientras cae la estrella.
  const glow = Math.sin(Math.PI * k);
  if (glow > 0.05) {
    const ring = Math.max(3, camera.cellPx * 1.5) * (1 + 0.4 * glow);
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * 2 * Math.PI + s.spin * t * 4;
      const rr = ring * (0.8 + 0.2 * ((i * 5) % 3));
      p.rect(
        Math.round(hx + Math.cos(a) * rr),
        Math.round(hy + Math.sin(a) * rr * 0.45),
        1,
        1,
        i % 3 === 0 ? WHITE : HOT[i % HOT.length]!,
        glow,
      );
    }
  }
  p.layer('base');
}
