// Un Painter de pruebas que apunta todo lo que le piden (no dibuja nada).
import type { MaskImage, PixelCtx, Painter, StarSpriteSpec } from '../../src/render/painter';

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
  masks: Array<{ image: MaskImage; x: number; w: number; alpha: number }> = [];
  mask(image: MaskImage, x: number, _y: number, w: number, _h: number, _c: string, alpha = 1) {
    this.masks.push({ image, x, w, alpha });
    return true;
  }
  /** Nombres de tiles pedidos; con `withTiles` dice que sí los tiene (como Pixi). */
  tiles: Array<{ name: string; x: number; y: number; size: number }> = [];
  withTiles = false;
  tile(name: string, x: number, y: number, size: number) {
    if (!this.withTiles) return false;
    this.tiles.push({ name, x, y, size });
    return true;
  }
  /** Imágenes pedidas; con `withSprites` dice que sí las tiene. */
  sprites: Array<{ path: string; cx: number; bottom: number; scale: number; alpha: number }> = [];
  withSprites = false;
  sprite(path: string, cx: number, bottom: number, scale: number, alpha = 1) {
    if (!this.withSprites) return false;
    this.sprites.push({ path, cx, bottom, scale, alpha });
    return true;
  }
  get total() {
    return this.rects.length + this.stars.length + this.texts.length + this.annuli.length;
  }
}
