// Un Painter de pruebas que apunta todo lo que le piden (no dibuja nada).
import type { PixelCtx, Painter, StarSpriteSpec } from '../../src/render/painter';

export interface RecordedRect {
  x: number;
  y: number;
  w: number;
  h: number;
  color: string;
  alpha: number;
}

export class RecordingPainter implements Painter {
  rects: RecordedRect[] = [];
  stars: Array<{ spec: StarSpriteSpec; cx: number; cy: number }> = [];
  texts: Array<{ text: string; x: number; y: number; color: string; alpha: number }> = [];
  annuli: Array<{ cx: number; cy: number; r0: number; r1: number; color: string }> = [];
  gasCalls = 0;
  layers: string[] = [];
  private readonly ctx: PixelCtx;

  constructor() {
    const rects = this.rects;
    this.ctx = {
      fillStyle: '',
      globalAlpha: 1,
      fillRect(x, y, w, h) {
        rects.push({ x, y, w, h, color: String(this.fillStyle), alpha: this.globalAlpha });
      },
    };
  }

  rect(x: number, y: number, w: number, h: number, color: string, alpha = 1) {
    this.rects.push({ x, y, w, h, color, alpha });
  }
  star(spec: StarSpriteSpec, cx: number, cy: number) {
    this.stars.push({ spec, cx, cy });
  }
  text(text: string, x: number, y: number, color: string, _align?: string, alpha = 1) {
    this.texts.push({ text, x, y, color, alpha });
  }
  annulus(cx: number, cy: number, r0: number, r1: number, color: string) {
    this.annuli.push({ cx, cy, r0, r1, color });
  }
  pixels(): PixelCtx {
    return this.ctx;
  }
  gas() {
    this.gasCalls++;
  }
  layer(l: string) {
    this.layers.push(l);
  }
  get total() {
    return this.rects.length + this.stars.length + this.texts.length + this.annuli.length;
  }
}
