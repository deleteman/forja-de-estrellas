// Painter sobre un contexto 2D: las mismas llamadas que hacían las capas antes de la migración
// (fillStyle, globalAlpha, fillRect, drawImage), así que el Canvas se ve exactamente igual.
import type { GasGrid } from '../../sim/gas';
import type { Camera } from '../camera';
import { drawText, type TextAlign } from '../font';
import type { GasLayer } from '../gasLayer';
import type { Painter, StarSpriteSpec } from '../painter';
import { starSprite } from '../starLayer';

type Ctx = Pick<CanvasRenderingContext2D, 'fillRect' | 'drawImage' | 'fillStyle' | 'globalAlpha'>;

export class CanvasPainter implements Painter {
  constructor(
    private readonly ctx: Ctx,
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

  text(text: string, x: number, y: number, color: string, align: TextAlign = 'left'): void {
    drawText(this.ctx as CanvasRenderingContext2D, text, x, y, color, 1, align);
  }

  gas(_gas: GasGrid, camera: Camera): void {
    this.gasLayer?.draw(this.ctx as CanvasRenderingContext2D, camera);
  }

  layer(): void {
    // En Canvas todo va al mismo lienzo.
  }
}
