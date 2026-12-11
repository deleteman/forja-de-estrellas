// Pantalla de título (maqueta B «La forja»): nebulosa y estrellas en capas que se mueven un poco
// (parallax), la estrella granulada a la izquierda con fogonazos de vez en cuando (los mismos de la
// vista de sistema, flareLayer.ts) y el título dorado. Corre con segundos reales. Las cuentas
// están en titleArt.ts.
import { FlareFx } from '../flareLayer';
import { GLYPH_H, drawText, measureText } from '../font';
import type { Rect } from '../ui/widgets';
import {
  FIELD_H,
  FIELD_W,
  NEBULA_DEPTH,
  STAR_FPS,
  TITLE_LINES,
  TITLE_SCALE,
  layerPoint,
  nebulaPixels,
  nextFlareDelay,
  starLayers,
  titleLayout,
  titleStarPixels,
  titleSway,
  type StarLayer,
  type TitleLayout,
} from './titleArt';

/** Margen de la nebulosa para que el balanceo no deje ver el borde. */
const NEBULA_PAD = 3;
/** Id de la estrella del título en FlareFx (no es un cuerpo del mundo). */
const TITLE_STAR = -1;
/** Hasta dónde llega la onda del fogonazo, más allá del borde de la estrella. */
const FLARE_REACH = 22;
/** Bandas del dorado del título, de arriba abajo (desde, hasta, color). */
const TITLE_BANDS = [
  [0, 0.4, '#fff0a8'],
  [0.4, 0.7, '#ffc23a'],
  [0.7, 1, '#f08a2a'],
] as const;
const TITLE_SHADOW = '#2a1006';

type Image = OffscreenCanvas | HTMLCanvasElement;

function imageOf(w: number, h: number, pixels: Uint8ClampedArray): Image | null {
  if (typeof ImageData === 'undefined') return null;
  let canvas: Image;
  if (typeof OffscreenCanvas !== 'undefined') canvas = new OffscreenCanvas(w, h);
  else if (typeof document !== 'undefined') {
    canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
  } else return null;
  const g = canvas.getContext('2d') as CanvasRenderingContext2D | null;
  if (!g) return null;
  g.putImageData(new ImageData(new Uint8ClampedArray(pixels), w, h), 0, 0);
  return canvas;
}

export class TitleBackdrop {
  private readonly layers: StarLayer[] = starLayers();
  private readonly flares = new FlareFx();
  private nebula: { key: string; image: Image | null } | null = null;
  private star: { key: string; image: Image | null } | null = null;
  private nextFlare = 1.5;
  private readonly rnd = Math.random;

  /** Dónde va cada cosa en una pantalla de w × h con el botón de la versión en `corner`. */
  layout(w: number, h: number, corner: Rect): TitleLayout {
    return titleLayout(w, h, corner, (t) => measureText(t, TITLE_SCALE));
  }

  /** Fondo, estrellas y, con `withStar`, la estrella grande con sus fogonazos. */
  draw(ctx: CanvasRenderingContext2D, w: number, h: number, l: TitleLayout, t: number, withStar: boolean): void {
    ctx.fillStyle = '#07050a';
    ctx.fillRect(0, 0, w, h);
    this.drawNebula(ctx, w, h, l, t);
    this.drawStars(ctx, w, h, t);
    if (withStar) this.drawStar(ctx, l, t);
  }

  private drawNebula(ctx: CanvasRenderingContext2D, w: number, h: number, l: TitleLayout, t: number): void {
    const key = `${w}x${h}`;
    if (this.nebula?.key !== key) {
      const nw = w + 2 * NEBULA_PAD;
      const nh = h + 2 * NEBULA_PAD;
      const { x, y, r } = l.star;
      const pixels = nebulaPixels(nw, nh, x + NEBULA_PAD, y + NEBULA_PAD, r);
      this.nebula = { key, image: imageOf(nw, nh, pixels) };
    }
    if (!this.nebula.image) return;
    const s = titleSway(t);
    const ox = Math.round(-NEBULA_PAD - s.x * NEBULA_DEPTH);
    const oy = Math.round(-NEBULA_PAD - s.y * NEBULA_DEPTH);
    ctx.drawImage(this.nebula.image, ox, oy);
  }

  private drawStars(ctx: CanvasRenderingContext2D, w: number, h: number, t: number): void {
    for (const layer of this.layers) {
      for (const st of layer.stars) {
        const p = layerPoint(st.x, st.y, layer.depth, t);
        if (p.x >= w || p.y >= h || p.x >= FIELD_W || p.y >= FIELD_H) continue;
        ctx.globalAlpha = 0.65 + 0.35 * Math.sin(t * st.speed + st.phase);
        ctx.fillStyle = st.color;
        ctx.fillRect(p.x, p.y, 1, 1);
        if (st.cross) {
          ctx.globalAlpha *= 0.6;
          ctx.fillRect(p.x - 2, p.y, 2, 1);
          ctx.fillRect(p.x + 1, p.y, 2, 1);
          ctx.fillRect(p.x, p.y - 2, 1, 2);
          ctx.fillRect(p.x, p.y + 1, 1, 2);
        }
      }
    }
    ctx.globalAlpha = 1;
  }

  private drawStar(ctx: CanvasRenderingContext2D, l: TitleLayout, t: number): void {
    const { x, y, r } = l.star;
    if (r <= 0) return;
    const frame = Math.floor(t * STAR_FPS);
    const key = `${r}|${frame}`;
    if (this.star?.key !== key) {
      this.star = { key, image: imageOf(2 * r, 2 * r, titleStarPixels(r, frame / STAR_FPS)) };
    }
    if (this.star.image) ctx.drawImage(this.star.image, x - r, y - r);
    if (t >= this.nextFlare) {
      this.flares.onEvent({ type: 'flare', year: 0, id: TITLE_STAR, radiusAU: 0 }, t);
      this.nextFlare = t + nextFlareDelay(this.rnd);
    }
    this.flares.draw(ctx, TITLE_STAR, x, y, r, r + FLARE_REACH, t, r / 20);
  }

  /** El título en dos líneas, dorado con sombra. */
  drawTitle(ctx: CanvasRenderingContext2D, l: TitleLayout): void {
    TITLE_LINES.forEach((text, i) => {
      const y = l.title.ys[i]!;
      const w = measureText(text, TITLE_SCALE);
      const h = GLYPH_H * TITLE_SCALE;
      drawText(ctx, text, l.title.cx + 1, y + 2, TITLE_SHADOW, TITLE_SCALE, 'center');
      for (const [from, to, color] of TITLE_BANDS) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(Math.floor(l.title.cx - w / 2 - 1), y + Math.round(h * from), w + 2, Math.round(h * (to - from)));
        ctx.clip();
        drawText(ctx, text, l.title.cx, y, color, TITLE_SCALE, 'center');
        ctx.restore();
      }
    });
  }
}
