// Un gigante sin suelo (render Pixi): sus bandas de nubes, cada una una tira de la textura de
// colores que corre a su velocidad (bandScroll, la misma cuenta que el Canvas) y se repite a lo
// ancho para dar la vuelta.
import { Container, Rectangle, Sprite, Texture } from 'pixi.js';
import type { SurfaceRules } from '../../../rules/config';
import { bandScroll } from '../../surfaceLayout';
import type { SurfaceScene } from '../../surfaceScene';
import { colorTexture } from './colorTexture';

export interface BandsDraw {
  scene: SurfaceScene;
  cell: number;
  top: number;
  scroll: number;
  dayClock: number;
  viewW: number;
  surface: Pick<SurfaceRules, 'bandRows' | 'bandSpeed'>;
}

export class PixiBands {
  readonly root = new Container();
  private frames: Texture[] = [];
  private source: Texture | null = null;

  render(d: BandsDraw): void {
    const { cols, rows } = d.scene.map;
    const tex = colorTexture(d.scene);
    const per = Math.max(1, d.surface.bandRows);
    if (tex !== this.source) {
      // Un trozo de textura por banda (sin copiar píxeles).
      for (const f of this.frames) f.destroy(false);
      this.frames = [];
      for (let j = 0; j < rows; j += per) {
        const h = Math.min(per, rows - j);
        this.frames.push(new Texture({ source: tex.source, frame: new Rectangle(0, j, cols, h) }));
      }
      this.source = tex;
    }
    const mapW = cols * d.cell;
    const sprites = this.root.children as Sprite[];
    let used = 0;
    this.frames.forEach((frame, band) => {
      const shift = bandScroll(band, d.scroll, d.dayClock, cols, d.surface);
      const x0 = -Math.round((((shift % cols) + cols) % cols) * d.cell);
      for (let x = x0; x < d.viewW; x += mapW) {
        let s = sprites[used];
        if (!s) {
          s = new Sprite(frame);
          s.roundPixels = true;
          this.root.addChild(s);
        }
        used++;
        s.visible = true;
        s.texture = frame;
        s.position.set(x, d.top + band * per * d.cell);
        s.setSize(mapW, frame.height * d.cell);
      }
    });
    for (let i = used; i < sprites.length; i++) sprites[i]!.visible = false;
  }

  destroy(): void {
    for (const f of this.frames) f.destroy(false);
    this.root.destroy({ children: true });
  }
}
