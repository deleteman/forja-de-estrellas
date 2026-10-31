// Estrellas pixeladas con halo, y el aspecto de cada fase: la gigante roja se hincha y enrojece,
// la que funde hierro parpadea en blanco, la estrella de neutrones lanza haces como un faro y el
// agujero negro es un disco negro con un anillo brillante.
import starsJson from '../../data/stars.json';
import type { Rules } from '../rules/config';
import { lifetimeMy } from '../rules/stars';
import { brightness, currentRadius, redGiantProgress, type Body } from '../sim/bodies';
import type { Camera } from './camera';

export interface StarLook {
  label: string;
  color: string;
}

const TYPES = starsJson.types as Record<string, StarLook>;
const PHASES = starsJson.phases as Record<string, { label: string; color?: string }>;
export const NEBULA_PALETTE: readonly string[] = starsJson.nebulaPalette;

export function starLook(type: string): StarLook {
  return TYPES[type] ?? { label: type, color: '#ffffff' };
}

export function phaseLabel(phase: string): string {
  return PHASES[phase]?.label ?? phase;
}

function phaseColor(phase: string, fallback: string): string {
  return PHASES[phase]?.color ?? fallback;
}

export function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function mixHex(a: string, b: string, t: number): string {
  const [ar, ag, ab] = hexToRgb(a);
  const [br, bg, bb] = hexToRgb(b);
  const c = (x: number, y: number) =>
    Math.round(x + (y - x) * t)
      .toString(16)
      .padStart(2, '0');
  return `#${c(ar, br)}${c(ag, bg)}${c(ab, bb)}`;
}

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

function blit(ctx: CanvasRenderingContext2D, sprite: HTMLCanvasElement, sx: number, sy: number) {
  ctx.drawImage(sprite, Math.round(sx - sprite.width / 2), Math.round(sy - sprite.height / 2));
}

function drawBlackHole(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  rpx: number,
  t: number,
) {
  const r = Math.max(2, Math.round(rpx));
  const ring = phaseColor('black_hole', '#ffb060');
  blit(ctx, starSprite(ring, r + 1, 0.6, 1.6), sx, sy);
  ctx.fillStyle = '#000';
  for (let y = -r; y <= r; y++) {
    const w = Math.floor(Math.sqrt(r * r - y * y));
    ctx.fillRect(Math.round(sx) - w, Math.round(sy) + y, w * 2 + 1, 1);
  }
  // Anillo brillante que gira despacio.
  ctx.fillStyle = '#fff1d0';
  const n = Math.max(8, r * 4);
  for (let i = 0; i < n; i += 2) {
    const a = (i / n) * Math.PI * 2 + t * 0.8;
    ctx.fillRect(
      Math.round(sx + Math.cos(a) * (r + 1)),
      Math.round(sy + Math.sin(a) * (r + 1)),
      1,
      1,
    );
  }
}

function drawNeutronStar(ctx: CanvasRenderingContext2D, sx: number, sy: number, t: number) {
  const color = phaseColor('neutron_star', '#a8dcff');
  blit(ctx, starSprite(color, 1, 1, 2), sx, sy);
  // Dos haces opuestos que giran: el «faro».
  const a = t * 4;
  ctx.fillStyle = color;
  for (let d = 2; d < 8; d++) {
    const k = d < 5 ? 1 : 0.5;
    ctx.globalAlpha = k;
    ctx.fillRect(Math.round(sx + Math.cos(a) * d), Math.round(sy + Math.sin(a) * d), 1, 1);
    ctx.fillRect(Math.round(sx - Math.cos(a) * d), Math.round(sy - Math.sin(a) * d), 1, 1);
  }
  ctx.globalAlpha = 1;
}

export function drawStar(
  ctx: CanvasRenderingContext2D,
  camera: Camera,
  body: Body,
  rules: Rules,
  timeSec: number,
): void {
  const [sx, sy] = camera.toScreen(body.x, body.y);
  const rpx = currentRadius(body, rules) * camera.cellPx;
  const base = starLook(body.type).color;
  switch (body.phase) {
    case 'black_hole':
      drawBlackHole(ctx, sx, sy, rpx, timeSec);
      return;
    case 'neutron_star':
      drawNeutronStar(ctx, sx, sy, timeSec);
      return;
    case 'white_dwarf':
      blit(
        ctx,
        starSprite(phaseColor('white_dwarf', '#fff'), 1, brightness(body, rules), 1.5),
        sx,
        sy,
      );
      return;
    case 'nebula':
      blit(ctx, starSprite('#ffffff', 1, 1, 2), sx, sy);
      return;
    case 'red_giant': {
      const p = redGiantProgress(body, lifetimeMy(body.mass, rules) * 1e6, rules);
      const color = mixHex(base, phaseColor('red_giant', '#ff5a3a'), Math.min(1, p * 2));
      blit(ctx, starSprite(color, rpx, 0.9, 0.8), sx, sy);
      return;
    }
    case 'iron_flash': {
      const on = Math.floor(timeSec * 8) % 2 === 0;
      blit(ctx, starSprite(on ? '#ffffff' : base, rpx * (on ? 1.15 : 1), 1, on ? 2 : 1.2), sx, sy);
      return;
    }
    default: {
      const light = 0.25 + 0.75 * brightness(body, rules);
      blit(ctx, starSprite(base, rpx, light), sx, sy);
    }
  }
}

export function drawStars(
  ctx: CanvasRenderingContext2D,
  camera: Camera,
  bodies: Body[],
  rules: Rules,
  timeSec: number,
): void {
  for (const b of bodies) drawStar(ctx, camera, b, rules, timeSec);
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
