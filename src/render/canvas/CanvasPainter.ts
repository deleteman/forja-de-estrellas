// Painter sobre un contexto 2D: las mismas llamadas que hacían las capas antes de la migración
// (fillStyle, globalAlpha, fillRect, drawImage), así que el Canvas se ve exactamente igual.
import type { GasGrid } from '../../sim/gas';
import type { Camera } from '../camera';
import { drawText, type TextAlign } from '../font';
import type { GasLayer } from '../gasLayer';
import type { Painter, PixelCtx, StarSpriteSpec } from '../painter';
import { starSprite } from '../starLayer';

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
}
