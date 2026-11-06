// Estrellas pixeladas con halo, y el aspecto de cada fase: la gigante roja se hincha y enrojece,
// la que funde hierro parpadea en blanco, la estrella de neutrones lanza haces como un faro y el
// agujero negro es un disco negro con un anillo brillante.
import type { Rules } from '../rules/config';
import { currentRadius, type Body } from '../sim/bodies';
import type { Camera } from './camera';
import type { Painter } from './painter';
import { BODY_LOOKS } from './region/bodies/registry';

export {
  NEBULA_PALETTE,
  hexToRgb,
  mixHex,
  phaseColor,
  phaseLabel,
  starLook,
  type StarLook,
} from './starColors';
import { hexToRgb, starLook } from './starColors';

const cache = new Map<string, HTMLCanvasElement>();

/** Sprite de una estrella: disco del color, centro más claro y halo que se desvanece. */
export function starSprite(
  color: string,
  radiusPx: number,
  light = 1,
  haloScale = 1.2,
): HTMLCanvasElement {
  const r = Math.max(1, Math.round(radiusPx));
  const lightQ = Math.round(light * 10) / 10;
  const key = `${color}|${r}|${lightQ}|${haloScale}`;
  const hit = cache.get(key);
  if (hit) return hit;

  const halo = Math.round(r * haloScale + 2);
  const size = (r + halo) * 2 + 1;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const [cr, cg, cb] = hexToRgb(color);
  const c = r + halo;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const d = Math.hypot(x - c, y - c);
      const p = (y * size + x) * 4;
      if (d <= r) {
        const core = r > 1 ? Math.max(0, 1 - d / (r * 0.6)) : 0;
        img.data[p] = (cr + (255 - cr) * core * 0.7) * lightQ;
        img.data[p + 1] = (cg + (255 - cg) * core * 0.7) * lightQ;
        img.data[p + 2] = (cb + (255 - cb) * core * 0.7) * lightQ;
        img.data[p + 3] = 255;
      } else if (d <= r + halo) {
        const t = 1 - (d - r) / halo;
        // Halo en escalones (pixel art), no degradado continuo.
        const a = Math.round(t * t * 4) / 4;
        img.data[p] = cr;
        img.data[p + 1] = cg;
        img.data[p + 2] = cb;
        img.data[p + 3] = 255 * a * 0.45 * lightQ;
      }
    }
  }
  ctx.putImageData(img, 0, 0);
  if (cache.size > 400) cache.clear();
  cache.set(key, canvas);
  return canvas;
}

/** Una estrella (o resto) en el mapa, con el aspecto de su fase (region/bodies/registry.ts). */
export function drawStar(
  painter: Painter,
  camera: Pick<Camera, 'toScreen' | 'cellPx'>,
  body: Body,
  rules: Rules,
  timeSec: number,
): void {
  const [sx, sy] = camera.toScreen(body.x, body.y);
  const look = BODY_LOOKS[body.phase] ?? BODY_LOOKS.main_sequence;
  look(painter, {
    body,
    rules,
    sx,
    sy,
    rpx: currentRadius(body, rules) * camera.cellPx,
    base: starLook(body.type).color,
    time: timeSec,
  });
}

export function drawStars(
  painter: Painter,
  camera: Camera,
  bodies: Body[],
  rules: Rules,
  timeSec: number,
): void {
  painter.layer('glow');
  for (const b of bodies) drawStar(painter, camera, b, rules, timeSec);
  painter.layer('base');
}

/** Puntos de un anillo punteado: uno sí y otro no, más cuanto más grande. */
export function ringPoints(
  sx: number,
  sy: number,
  r: number,
  dashes = 24,
): Array<[number, number]> {
  const n = Math.max(8, Math.round(dashes * Math.max(1, r / 12)));
  const out: Array<[number, number]> = [];
  for (let i = 0; i < n; i += 2) {
    const a = (i / n) * Math.PI * 2;
    out.push([Math.round(sx + Math.cos(a) * r), Math.round(sy + Math.sin(a) * r)]);
  }
  return out;
}

/** Anillo punteado (para pinceles, selección...) en un contexto 2D. Coordenadas de pantalla. */
export function drawRing(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  r: number,
  color: string,
  dashes = 24,
): void {
  ctx.fillStyle = color;
  for (const [x, y] of ringPoints(sx, sy, r, dashes)) ctx.fillRect(x, y, 1, 1);
}

/** El mismo anillo punteado con un Painter (capas de la escena). */
export function paintRing(
  p: Painter,
  sx: number,
  sy: number,
  r: number,
  color: string,
  dashes = 24,
  alpha = 1,
): void {
  for (const [x, y] of ringPoints(sx, sy, r, dashes)) p.rect(x, y, 1, 1, color, alpha);
}
