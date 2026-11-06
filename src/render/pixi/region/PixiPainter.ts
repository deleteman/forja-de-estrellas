// Painter sobre Pixi: cada fotograma las capas piden rectángulos, estrellas y textos, y aquí se
// reutilizan sprites ya creados (uno por cosa, en el orden en que se piden), así que no se crea ni
// se destruye nada mientras el número de cosas no crezca. Los colores se ajustan a la paleta
// (data/palette.json). Los rectángulos son el sprite blanco teñido: Pixi los junta en muy pocas
// llamadas de dibujo.
import { BitmapText, Container, Sprite, Texture } from 'pixi.js';
import type { GasGrid } from '../../../sim/gas';
import type { Camera } from '../../camera';
import { measureText, type TextAlign } from '../../font';
import type { PaintLayer, Painter, StarSpriteSpec } from '../../painter';
import { starSprite } from '../../starLayer';
import { pixelText, setPixelText } from '../assets/Fonts';
import { NO_TINT, PALETTE } from '../assets/Palette';
import { GasTexture } from './GasTexture';

/** Estrellas distintas guardadas como textura; al pasarse se empieza de cero. */
const STAR_CACHE_MAX = 400;

export class PixiPainter implements Painter {
  /** Todo lo de la región: el PixiRenderer lo pone en su escena. */
  readonly root = new Container();
  private readonly sprites = new Container();
  private readonly texts = new Container();
  private used = 0;
  private textsUsed = 0;
  private readonly starTextures = new Map<string, Texture>();
  private gasTexture: GasTexture | null = null;
  /** Celdas de gas rehechas en el último fotograma. */
  gasDirty = 0;
  private current: PaintLayer = 'base';

  constructor() {
    this.root.addChild(this.sprites, this.texts);
  }

  /** Empieza un fotograma: todo lo del anterior se puede reutilizar. */
  begin(): void {
    this.used = 0;
    this.textsUsed = 0;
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
    return s;
  }

  rect(x: number, y: number, w: number, h: number, color: string, alpha = 1): void {
    if (alpha <= 0 || w <= 0 || h <= 0) return;
    const s = this.next(Texture.WHITE);
    s.position.set(x, y);
    s.setSize(w, h);
    s.tint = PALETTE.snap(color);
    s.alpha = alpha;
  }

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
  }

  text(text: string, x: number, y: number, color: string, align: TextAlign = 'left'): void {
    let t = this.texts.children[this.textsUsed] as BitmapText | undefined;
    if (!t) {
      t = pixelText(text); // blanco: el color lo pone el tinte
      this.texts.addChild(t);
    } else {
      setPixelText(t, text);
    }
    this.textsUsed++;
    t.visible = true;
    t.tint = PALETTE.snap(color);
    const w = measureText(text);
    const left = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
    t.position.set(Math.round(left), Math.round(y));
  }

  gas(gas: GasGrid, camera: Camera): void {
    if (!this.gasTexture || this.gasTexture.gas !== gas) {
      this.gasTexture?.destroy();
      this.gasTexture = new GasTexture(gas);
    }
    this.gasDirty = this.gasTexture.update();
    const s = this.next(this.gasTexture.texture);
    const ppc = camera.cellPx;
    s.position.set(Math.round(-camera.x * ppc), Math.round(-camera.y * ppc));
    s.setSize(Math.round(gas.cols * ppc), Math.round(gas.rows * ppc));
    s.tint = NO_TINT;
    s.alpha = 1;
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
    this.gasTexture?.destroy();
    this.root.removeFromParent();
    this.root.destroy({ children: true });
  }
}
