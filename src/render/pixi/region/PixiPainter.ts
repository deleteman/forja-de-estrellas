// Painter sobre Pixi: cada fotograma las capas piden rectángulos, estrellas y textos, y aquí se
// reutilizan sprites ya creados (uno por cosa, en el orden en que se piden), así que no se crea ni
// se destruye nada mientras el número de cosas no crezca. Los colores se ajustan a la paleta
// (data/palette.json). Los rectángulos son el sprite blanco teñido: Pixi los junta en muy pocas
// llamadas de dibujo.
import { BitmapText, BlurFilter, Container, Sprite, Texture, type BLEND_MODES } from 'pixi.js';
import type { GasGrid } from '../../../sim/gas';
import type { Camera } from '../../camera';
import { measureText, type TextAlign } from '../../font';
import type { TileAtlas } from '../assets/Atlas';
import { multiplyAlpha } from '../surface/Shading';
import { objectOnScreen, objectRect } from '../surface/detailProps';
import { rules } from '../../../rules/config';
import {
  annulusSpans,
  type ColorSwap,
  type MaskImage,
  parseCssColor,
  type PaintLayer,
  type Painter,
  type PixelCtx,
  type SpriteOpts,
  type StarSpriteSpec,
} from '../../painter';
import { spriteSource } from '../../spriteUrls';
import { starSprite } from '../../starLayer';
import { pixelText, setPixelText } from '../assets/Fonts';
import { NO_TINT, PALETTE } from '../assets/Palette';
import { GasTexture } from './GasTexture';
import { farColor, gasIsFar, viewCells } from '../../gasLayer';
import { bloomStrength } from './shaderFx';

const CSS_CACHE = new Map<string, { hex: string; alpha: number } | null>();

/** Un color de las capas (hex o rgba) ya entendido, con caché: se pide miles de veces. */
function cssColor(css: string): { hex: string; alpha: number } | null {
  let c = CSS_CACHE.get(css);
  if (c === undefined) {
    c = parseCssColor(css);
    CSS_CACHE.set(css, c);
  }
  return c;
}

/** Estrellas distintas guardadas como textura; al pasarse se empieza de cero. */
const STAR_CACHE_MAX = 400;
/** Lo mismo para las imágenes de una tinta (nubes de cada planeta). */
const MASK_CACHE_MAX = 16;

/** Desenfoque del brillo (bloom) y lo que suma de base. */
const BLOOM_BLUR = 3;
const BLOOM_ALPHA = 0.55;

/** Cómo se mezcla cada capa con lo de debajo. */
const LAYER_BLEND: Record<PaintLayer, BLEND_MODES> = {
  base: 'normal',
  glow: 'normal',
  shade: 'multiply',
  light: 'add',
};

/** Una imagen de una tinta como textura blanca con su transparencia (el color lo pone el tinte). */
function maskTexture(image: MaskImage): Texture {
  const canvas = document.createElement('canvas');
  canvas.width = image.w;
  canvas.height = image.h;
  const g = canvas.getContext('2d')!;
  const data = g.createImageData(image.w, image.h);
  for (let k = 0; k < image.alpha.length; k++) {
    data.data[k * 4] = 255;
    data.data[k * 4 + 1] = 255;
    data.data[k * 4 + 2] = 255;
    data.data[k * 4 + 3] = image.alpha[k]!;
  }
  g.putImageData(data, 0, 0);
  const tex = Texture.from(canvas);
  tex.source.scaleMode = 'nearest';
  return tex;
}

/** Imágenes a color de art/ como textura, sin suavizado (null mientras se cargan). */
const IMAGE_TEXTURES = new Map<string, Texture | null>();

function imageTexture(path: string, swap?: ColorSwap): Texture | null {
  if (typeof document === 'undefined') return null;
  const key = swap ? `${path}|${swap.key}` : path;
  const cached = IMAGE_TEXTURES.get(key);
  if (cached !== undefined) return cached;
  const img = spriteSource(path, swap);
  if (!img) return null;
  const tex = Texture.from(img.source);
  tex.source.scaleMode = 'nearest';
  IMAGE_TEXTURES.set(key, tex);
  return tex;
}

export class PixiPainter implements Painter {
  /** Todo lo de la región: el PixiRenderer lo pone en su escena. */
  readonly root = new Container();
  private readonly sprites = new Container();
  /**
   * El brillo (bloom): una copia de lo que va en la capa `glow` y de cada estrella, desenfocada y
   * sumada encima. Solo brilla eso: ni el gas ni la interfaz.
   */
  private readonly bloom = new Container();
  private bloomUsed = 0;
  /** Se apaga en modo ligero. */
  bloomOn = true;
  /** Brillo de más en este fotograma (pulsos de supernovas, kilonovas, novas). */
  bloomBoost = 0;
  private readonly texts = new Container();
  private used = 0;
  private textsUsed = 0;
  private readonly starTextures = new Map<string, Texture>();
  private gasTexture: GasTexture | null = null;
  /** Celdas de gas rehechas en el último fotograma. */
  gasDirty = 0;
  private current: PaintLayer = 'base';
  private readonly maskTextures = new Map<string, Texture>();

  /** Con `atlas`, sabe dibujar tiles (la superficie); sin él, `tile` dice que no. */
  constructor(private readonly atlas: TileAtlas | null = null) {
    this.bloom.blendMode = 'add';
    this.bloom.filters = [new BlurFilter({ strength: BLOOM_BLUR, quality: 2 })];
    this.root.addChild(this.sprites, this.bloom, this.texts);
  }

  /** Empieza un fotograma: todo lo del anterior se puede reutilizar. */
  begin(): void {
    this.pixelCtx.globalAlpha = 1;
    this.used = 0;
    this.textsUsed = 0;
    this.bloomUsed = 0;
    this.current = 'base';
    if (this.starTextures.size > STAR_CACHE_MAX) {
      for (const t of this.starTextures.values()) t.destroy(true);
      this.starTextures.clear();
    }
  }

  /** Acaba el fotograma: esconde lo que sobró. */
  end(): void {
    const sprites = this.sprites.children;
    for (let i = this.used; i < sprites.length; i++) sprites[i]!.visible = false;
    const texts = this.texts.children;
    for (let i = this.textsUsed; i < texts.length; i++) texts[i]!.visible = false;
    const glow = this.bloom.children;
    for (let i = this.bloomUsed; i < glow.length; i++) glow[i]!.visible = false;
    // Sin nada que brille, el desenfoque no se calcula.
    this.bloom.visible = this.bloomUsed > 0;
  }

  /** Copia de un sprite en el brillo, con `strength` (0..1) de su transparencia. */
  private glowCopy(from: Sprite, strength: number): void {
    if (!this.bloomOn || strength <= 0) return;
    let s = this.bloom.children[this.bloomUsed] as Sprite | undefined;
    if (!s) {
      s = new Sprite(from.texture);
      this.bloom.addChild(s);
    } else if (s.texture !== from.texture) {
      s.texture = from.texture;
    }
    this.bloomUsed++;
    s.visible = true;
    s.position.copyFrom(from.position);
    s.scale.copyFrom(from.scale);
    s.tint = from.tint;
    s.alpha = Math.min(1, from.alpha * strength * BLOOM_ALPHA * (1 + this.bloomBoost));
  }

  /** Cuántos sprites se usaron en el último fotograma. */
  get spriteCount(): number {
    return this.used;
  }

  private next(texture: Texture): Sprite {
    let s = this.sprites.children[this.used] as Sprite | undefined;
    if (!s) {
      s = new Sprite(texture);
      s.roundPixels = true;
      this.sprites.addChild(s);
    } else if (s.texture !== texture) {
      s.texture = texture;
    }
    this.used++;
    s.visible = true;
    // setSize conserva el signo de la escala: un sprite volteado antes no debe salir volteado.
    if (s.scale.x < 0) s.scale.x = -s.scale.x;
    const blend = LAYER_BLEND[this.current];
    if (s.blendMode !== blend) s.blendMode = blend;
    return s;
  }

  rect(x: number, y: number, w: number, h: number, color: string, alpha = 1): void {
    if (alpha <= 0 || w <= 0 || h <= 0) return;
    const c = cssColor(color);
    if (!c || c.alpha <= 0) return;
    const s = this.next(Texture.WHITE);
    s.position.set(x, y);
    s.setSize(w, h);
    if (this.current === 'shade') {
      // La sombra no pone su color encima: multiplica por el de la noche lo que oscurece.
      const night = PALETTE.color('night.shade');
      s.tint = night;
      s.alpha = multiplyAlpha(alpha * c.alpha, night);
    } else {
      s.tint = PALETTE.snap(c.hex);
      s.alpha = alpha * c.alpha;
      if (this.current === 'glow') this.glowCopy(s, 1);
    }
  }

  mask(image: MaskImage, x: number, y: number, w: number, h: number, color: string, alpha = 1) {
    if (typeof document === 'undefined') return false;
    let tex = this.maskTextures.get(image.key);
    if (!tex) {
      if (this.maskTextures.size >= MASK_CACHE_MAX) {
        for (const t of this.maskTextures.values()) t.destroy(true);
        this.maskTextures.clear();
      }
      tex = maskTexture(image);
      this.maskTextures.set(image.key, tex);
    }
    const s = this.next(tex);
    s.position.set(x, y);
    s.setSize(w, h);
    s.tint = PALETTE.snap(cssColor(color)?.hex ?? color);
    s.alpha = alpha;
    return true;
  }

  tile(name: string, x: number, y: number, size: number, color: string, alpha = 1): boolean {
    // Desde que el suelo lleva objetos, el objeto a color de art/terreno/objetos/ (sin teñir),
    // reducido a la casilla y en el mismo sitio que en el horneado.
    const full = objectOnScreen(size, rules.surface.lod.layers.tiles)
      ? this.atlas?.objectDetail(name)
      : null;
    const obj = full && this.atlas?.objectDetail(name, Math.ceil(size));
    if (full && obj && this.atlas) {
      const r = objectRect(full.width, full.height, this.atlas.detailTile, x, y, size);
      const s = this.next(obj);
      s.position.set(r.x, r.y);
      s.setSize(r.w, r.h);
      s.tint = NO_TINT;
      s.alpha = alpha;
      return true;
    }
    const tex = this.atlas?.tile(name, size);
    if (!tex) return false;
    const s = this.next(tex);
    s.position.set(Math.round(x), Math.round(y));
    s.setSize(size, size);
    s.tint = PALETTE.snap(cssColor(color)?.hex ?? color);
    s.alpha = alpha;
    return true;
  }

  sprite(
    path: string,
    cx: number,
    bottom: number,
    scale: number,
    alpha = 1,
    opts?: SpriteOpts,
  ): boolean {
    const tex = imageTexture(path, opts?.swap);
    if (!tex) return false;
    const w = Math.max(1, Math.round(tex.width * scale * (opts?.sx ?? 1)));
    const h = Math.max(1, Math.round(tex.height * scale * (opts?.sy ?? 1)));
    const s = this.next(tex);
    const x = Math.round(cx - w / 2);
    s.setSize(w, h);
    if (opts?.flip) {
      // Volteado: escala negativa desde el borde derecho (next() la deja en positivo al reusar).
      s.scale.x = -s.scale.x;
      s.position.set(x + w, Math.round(bottom - h));
    } else {
      s.position.set(x, Math.round(bottom - h));
    }
    s.tint = NO_TINT;
    s.alpha = alpha;
    return true;
  }

  annulus(cx: number, cy: number, r0: number, r1: number, color: string, alpha = 1): void {
    for (const [x, y, w] of annulusSpans(cx, cy, r0, r1)) this.rect(x, y, w, 1, color, alpha);
  }

  pixels(): PixelCtx {
    return this.pixelCtx;
  }

  /** Adaptador para las capas de puntos: cada fillRect es un rect con el color y alfa puestos. */
  private readonly pixelCtx: PixelCtx = {
    fillStyle: '',
    globalAlpha: 1,
    fillRect: (x: number, y: number, w: number, h: number) => {
      const ctx = this.pixelCtx;
      this.rect(x, y, w, h, String(ctx.fillStyle), ctx.globalAlpha);
    },
  };

  star(spec: StarSpriteSpec, cx: number, cy: number): void {
    const color = PALETTE.snapHex(spec.color);
    const key = `${color}|${Math.max(1, Math.round(spec.radiusPx))}|${Math.round(spec.light * 10)}|${spec.haloScale}`;
    let texture = this.starTextures.get(key);
    if (!texture) {
      texture = Texture.from(starSprite(color, spec.radiusPx, spec.light, spec.haloScale));
      texture.source.scaleMode = 'nearest';
      this.starTextures.set(key, texture);
    }
    const s = this.next(texture);
    s.position.set(Math.round(cx - texture.width / 2), Math.round(cy - texture.height / 2));
    s.setSize(texture.width, texture.height);
    s.tint = NO_TINT;
    s.alpha = 1;
    this.glowCopy(s, bloomStrength(color));
  }

  text(
    text: string,
    x: number,
    y: number,
    color: string,
    align: TextAlign = 'left',
    alpha = 1,
  ): void {
    let t = this.texts.children[this.textsUsed] as BitmapText | undefined;
    if (!t) {
      t = pixelText(text); // blanco: el color lo pone el tinte
      this.texts.addChild(t);
    } else {
      setPixelText(t, text);
    }
    this.textsUsed++;
    t.visible = true;
    const c = cssColor(color);
    t.tint = PALETTE.snap(c?.hex ?? color);
    t.alpha = alpha * (c?.alpha ?? 1);
    const w = measureText(text);
    const left = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
    t.position.set(Math.round(left), Math.round(y));
  }

  gas(gas: GasGrid, camera: Camera): void {
    if (!this.gasTexture || this.gasTexture.gas !== gas) {
      this.gasTexture?.destroy();
      this.gasTexture = new GasTexture(gas);
    }
    const gt = this.gasTexture;
    const view = viewCells(camera);
    const ppc = camera.cellPx;
    const size = gas.size;
    if (gasIsFar(gas, camera)) {
      // De lejos, cada trozo es un cuadrado de su color medio.
      for (const t of gt.tiles.farTiles(view)) {
        const [sx, sy] = camera.toScreen(t.chunk.x0, t.chunk.y0);
        const side = Math.ceil(size * ppc);
        this.rect(Math.floor(sx), Math.floor(sy), side, side, farColor(t.far!.rgb), t.far!.alpha);
      }
      gt.release();
      this.gasDirty = 0;
      return;
    }
    this.gasDirty = gt.tiles.update(view);
    gt.release();
    for (const t of gt.tiles.visible) {
      const s = this.next(gt.textureOf(t));
      // Bordes redondeados igual a los dos lados: las teselas vecinas no dejan rendija.
      const x0 = Math.round((t.chunk.x0 - camera.x) * ppc);
      const y0 = Math.round((t.chunk.y0 - camera.y) * ppc);
      const x1 = Math.round((t.chunk.x0 + size - camera.x) * ppc);
      const y1 = Math.round((t.chunk.y0 + size - camera.y) * ppc);
      s.position.set(x0, y0);
      s.setSize(x1 - x0, y1 - y0);
      s.tint = NO_TINT;
      s.alpha = 1;
    }
  }

  layer(layer: PaintLayer): void {
    // De momento todo va en orden en el mismo contenedor; la capa se recuerda para separar el
    // brillo (bloom) en la sesión 5 sin tocar las capas que dibujan.
    this.current = layer;
  }

  get currentLayer(): PaintLayer {
    return this.current;
  }

  destroy(): void {
    for (const t of this.starTextures.values()) t.destroy(true);
    for (const t of this.maskTextures.values()) t.destroy(true);
    this.gasTexture?.destroy();
    this.root.removeFromParent();
    this.root.destroy({ children: true });
  }
}
