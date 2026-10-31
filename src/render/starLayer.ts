// Estrellas pixeladas con halo. Los sprites se generan una vez por (color, radio, brillo).
import starsJson from '../../data/stars.json';
import type { Rules } from '../rules/config';
import { starRadius } from '../rules/stars';
import { brightness, type Body } from '../sim/bodies';
import type { Camera } from './camera';

export interface StarLook {
  label: string;
  color: string;
}

const LOOKS = starsJson as Record<string, StarLook>;

export function starLook(type: string): StarLook {
  return LOOKS[type] ?? { label: type, color: '#ffffff' };
}

function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

const cache = new Map<string, HTMLCanvasElement>();

/** Sprite de una estrella: disco del color, centro más claro y halo que se desvanece. */
export function starSprite(color: string, radiusPx: number, light = 1): HTMLCanvasElement {
  const r = Math.max(1, Math.round(radiusPx));
  const lightQ = Math.round(light * 10) / 10;
  const key = `${color}|${r}|${lightQ}`;
  const hit = cache.get(key);
  if (hit) return hit;

  const halo = Math.round(r * 1.2 + 2);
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
  if (cache.size > 300) cache.clear();
  cache.set(key, canvas);
  return canvas;
}

export function drawStar(
  ctx: CanvasRenderingContext2D,
  camera: Camera,
  body: Body,
  rules: Rules,
): void {
  const [sx, sy] = camera.toScreen(body.x, body.y);
  const rpx = starRadius(body.mass, rules) * camera.cellPx;
  const light = 0.25 + 0.75 * brightness(body, rules);
  const sprite = starSprite(starLook(body.type).color, rpx, light);
  ctx.drawImage(sprite, Math.round(sx - sprite.width / 2), Math.round(sy - sprite.height / 2));
}

export function drawStars(
  ctx: CanvasRenderingContext2D,
  camera: Camera,
  bodies: Body[],
  rules: Rules,
): void {
  for (const b of bodies) drawStar(ctx, camera, b, rules);
}

/** Anillo punteado (para pinceles, selección...). Coordenadas de pantalla. */
export function drawRing(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  r: number,
  color: string,
  dashes = 24,
): void {
  ctx.fillStyle = color;
  const n = Math.max(8, Math.round(dashes * Math.max(1, r / 12)));
  for (let i = 0; i < n; i++) {
    if (i % 2) continue;
    const a = (i / n) * Math.PI * 2;
    ctx.fillRect(Math.round(sx + Math.cos(a) * r), Math.round(sy + Math.sin(a) * r), 1, 1);
  }
}
