// Painter sobre un contexto 2D: las mismas llamadas que hacían las capas antes de la migración
// (fillStyle, globalAlpha, fillRect, drawImage), así que el Canvas se ve exactamente igual.
import type { GasGrid } from '../../sim/gas';
import type { Camera } from '../camera';
import { drawText, type TextAlign } from '../font';
import type { GasLayer } from '../gasLayer';
import type { MaskImage, Painter, PixelCtx, SpriteOpts, StarSpriteSpec } from '../painter';
import { spriteSource } from '../spriteUrls';
import { starSprite } from '../starLayer';

type Offscreen = OffscreenCanvas | HTMLCanvasElement;

/** Un lienzo fuera de pantalla (null en Node, como en las pruebas). */
function offscreen(w: number, h: number): Offscreen | null {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  if (typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }
  return null;
}

/** Imágenes de una tinta ya pintadas (pocas a la vez: si se llena, se olvida todo). */
const MASKS = new Map<string, Offscreen | null>();
const MASKS_MAX = 16;

function maskCanvas(image: MaskImage, color: string): Offscreen | null {
  const key = `${image.key}|${color}`;
  if (MASKS.has(key)) return MASKS.get(key)!;
  const canvas = offscreen(image.w, image.h);
  const g = canvas?.getContext('2d') as CanvasRenderingContext2D | null | undefined;
  if (canvas && g) {
    // Cada transparencia distinta con su globalAlpha: las mismas llamadas de antes de la migración.
    g.fillStyle = color;
    const levels = [...new Set(image.alpha)].filter((a) => a > 0).sort((a, b) => a - b);
    for (const level of levels) {
      g.globalAlpha = level / 255;
      for (let k = 0; k < image.alpha.length; k++) {
        if (image.alpha[k] === level) g.fillRect(k % image.w, Math.floor(k / image.w), 1, 1);
      }
    }
    g.globalAlpha = 1;
  }
  if (MASKS.size >= MASKS_MAX) MASKS.clear();
  MASKS.set(key, canvas && g ? canvas : null);
  return MASKS.get(key)!;
}

export class CanvasPainter implements Painter {
  constructor(
    private readonly ctx: CanvasRenderingContext2D,
    private readonly gasLayer: GasLayer | null = null,
  ) {}

  rect(x: number, y: number, w: number, h: number, color: string, alpha = 1): void {
    const ctx = this.ctx;
    if (ctx.globalAlpha !== alpha) ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
    if (alpha !== 1) ctx.globalAlpha = 1;
  }

  star(spec: StarSpriteSpec, cx: number, cy: number): void {
    const sprite = starSprite(spec.color, spec.radiusPx, spec.light, spec.haloScale);
    this.ctx.drawImage(
      sprite,
      Math.round(cx - sprite.width / 2),
      Math.round(cy - sprite.height / 2),
    );
  }

  text(
    text: string,
    x: number,
    y: number,
    color: string,
    align: TextAlign = 'left',
    alpha = 1,
  ): void {
    if (alpha !== 1) this.ctx.globalAlpha = alpha;
    drawText(this.ctx, text, x, y, color, 1, align);
    if (alpha !== 1) this.ctx.globalAlpha = 1;
  }

  annulus(cx: number, cy: number, r0: number, r1: number, color: string, alpha = 1): void {
    const ctx = this.ctx;
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(cx, cy, r1, 0, Math.PI * 2);
    ctx.arc(cx, cy, r0, 0, Math.PI * 2, true);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  pixels(): PixelCtx {
    return this.ctx;
  }

  gas(_gas: GasGrid, camera: Camera): void {
    this.gasLayer?.draw(this.ctx, camera);
  }

  layer(): void {
    // En Canvas todo va al mismo lienzo.
  }

  mask(image: MaskImage, x: number, y: number, w: number, h: number, color: string, alpha = 1) {
    const canvas = maskCanvas(image, color);
    if (!canvas) return false;
    const ctx = this.ctx;
    const prev = ctx.globalAlpha;
    ctx.globalAlpha = alpha;
    ctx.drawImage(canvas as CanvasImageSource, x, y, w, h);
    ctx.globalAlpha = prev;
    return true;
  }

  tile(): boolean {
    // Sin hoja de tiles: quien llama dibuja sus puntos.
    return false;
  }

  sprite(
    path: string,
    cx: number,
    bottom: number,
    scale: number,
    alpha = 1,
    opts?: SpriteOpts,
  ): boolean {
    const img = spriteSource(path, opts?.swap);
    if (!img) return false;
    const w = Math.max(1, Math.round(img.w * scale * (opts?.sx ?? 1)));
    const h = Math.max(1, Math.round(img.h * scale * (opts?.sy ?? 1)));
    const ctx = this.ctx;
    const prev = ctx.globalAlpha;
    const smooth = ctx.imageSmoothingEnabled;
    ctx.globalAlpha = alpha;
    ctx.imageSmoothingEnabled = false;
    const x = Math.round(cx - w / 2);
    const y = Math.round(bottom - h);
    if (opts?.flip) {
      ctx.save();
      ctx.translate(x + w, y);
      ctx.scale(-1, 1);
      ctx.drawImage(img.source, 0, 0, w, h);
      ctx.restore();
    } else {
      ctx.drawImage(img.source, x, y, w, h);
    }
    ctx.imageSmoothingEnabled = smooth;
    ctx.globalAlpha = prev;
    return true;
  }
}
