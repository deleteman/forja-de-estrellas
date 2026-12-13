// El suelo de cerca a 48 px por casilla (fase 11, art/terreno/), encima de los horneados de
// BakedChunks: solo los trozos que se ven (detailPlan.ts), cada uno en su textura. Por casilla:
// el color del bioma (con relieve y tintes de la vida, de tileLooks), su dibujo en sombra y luz
// teñidos con ese color oscurecido y aclarado, y cada pareja de borde que entra (orilla, color y
// dibujo del bioma de lo otro, recortado; espuma en la del agua). Encima, el objeto a color de
// art/terreno/objetos/ (detailProps.ts; Kenney teñido si aún no tiene dibujo) y la frontera.
// Los pueblos van en el mismo horneado (detailTowns.ts): su suelo compuesto con las hojas de
// art/terreno/pueblo/ encima del bioma, y en sus casillas ni objeto ni icono de la ciudad.
import { CanvasSource, Container, RenderTexture, Sprite, Texture, type Renderer } from 'pixi.js';
import type { SurfaceLod } from '../../../rules/config';
import type { Rgba } from '../../surface/townFloor';
import { PALETTE } from '../assets/Palette';
import type { TileAtlas } from '../assets/Atlas';
import { addBorder, addGround, addObject } from './groundSprites';
import {
  detailCells,
  detailGrid,
  planDetail,
  visibleDetail,
  type BakedDetail,
  type DetailView,
} from './detailPlan';
import {
  bakeTownChunk,
  chunkArea,
  ChunkSigs,
  cutTownCoast,
  type ChunkTowns,
  type DetailTowns,
} from './detailTowns';
import type { TileLooks } from './tileLooks';

interface Baked extends BakedDetail {
  rt: RenderTexture;
}

export class DetailChunks {
  readonly layer = new Container();
  private readonly baked = new Map<number, Baked>();
  private readonly sigs = new ChunkSigs();
  private frame = 0;
  /** Trozos horneados en el último fotograma (para el panel de rendimiento). */
  rebaked = 0;

  constructor(private readonly atlas: TileAtlas) {}

  /** Hornea lo que falta de lo que se ve (con su tope por fotograma) y coloca los trozos. */
  render(
    renderer: Renderer,
    looks: TileLooks,
    v: DetailView,
    alpha: number,
    lod: SurfaceLod,
    towns: DetailTowns | null,
  ): void {
    this.rebaked = 0;
    this.frame++;
    const d = lod.detail;
    const { cols, rows } = looks;
    if (alpha <= 0) {
      this.layer.visible = false;
      return;
    }
    const spots = visibleDetail(v, cols, rows, d.chunk);
    const seen = spots.map((s) => s.chunk);
    const sigs = this.sigs.update(looks.sig, cols, rows, d.chunk, seen, towns);
    const plan = planDetail(seen, this.baked, sigs, d);
    this.layer.visible = plan.show;
    if (!plan.show) return;
    for (const c of plan.evict) {
      this.baked.get(c)?.rt.destroy(true);
      this.baked.delete(c);
    }
    for (const c of plan.bake) {
      this.bake(renderer, c, looks, sigs[c]!, d.chunk, this.sigs.townsAt(c, towns, d.chunk), towns);
    }
    this.rebaked = plan.bake.length;
    this.layer.alpha = alpha;
    const pool = this.layer.children as Sprite[];
    let used = 0;
    for (const spot of spots) {
      const b = this.baked.get(spot.chunk);
      if (!b) continue;
      b.used = this.frame;
      let s = pool[used];
      if (!s) {
        s = new Sprite();
        this.layer.addChild(s);
      }
      used++;
      s.visible = true;
      if (s.texture !== b.rt) s.texture = b.rt;
      s.position.set(spot.x, spot.y);
      s.setSize(spot.w, spot.h);
    }
    for (let i = used; i < pool.length; i++) pool[i]!.visible = false;
  }

  private bake(
    renderer: Renderer,
    chunk: number,
    looks: TileLooks,
    sig: number,
    size: number,
    ct: ChunkTowns,
    towns: DetailTowns | null,
  ) {
    const cell = this.atlas.detailTile;
    const { cols, rows } = looks;
    const { across } = detailGrid(cols, rows, size);
    const ci = chunk % across;
    const cj = Math.floor(chunk / across);
    const w = Math.min(size, cols - ci * size) * cell;
    const h = Math.min(size, rows - cj * size) * cell;
    let b = this.baked.get(chunk);
    if (!b) {
      b = {
        rt: RenderTexture.create({ width: w, height: h, scaleMode: 'nearest' }),
        sig,
        used: this.frame,
      };
      this.baked.set(chunk, b);
    }
    b.sig = sig;
    const tiles = new Container();
    const cells = detailCells(chunk, cols, rows, size);
    for (const k of cells) {
      const x = ((k % cols) - ci * size) * cell;
      const y = (Math.floor(k / cols) - cj * size) * cell;
      addGround(tiles, this.atlas, looks, k, x, y, cell, { biome: true, edges: true });
    }
    // El suelo de los pueblos, encima del bioma y debajo de los objetos y la frontera.
    const town =
      towns &&
      bakeTownChunk(
        ct,
        this.atlas.townSheets,
        chunkArea(chunk, cols, rows, size),
        cols,
        towns.env.stageIds,
        (hex) => PALETTE.snap(hex),
      );
    if (town) {
      // Lo que entra del agua por la costa (y su orilla) no lleva pueblo encima.
      const { edges, rims } = this.atlas.edgePixels;
      cutTownCoast(town, ct, looks.detail, chunk, cols, rows, size, edges, rims, cell);
    }
    const townTex = town ? textureOf(town) : null;
    if (townTex) tiles.addChild(new Sprite(townTex));
    for (const k of cells) {
      const x = ((k % cols) - ci * size) * cell;
      const y = (Math.floor(k / cols) - cj * size) * cell;
      if (!ct.cells.has(k)) addObject(tiles, this.atlas, looks, k, x, y, cell);
      addBorder(tiles, looks, k, x, y, cell);
    }
    renderer.render({ container: tiles, target: b.rt, clear: true });
    tiles.destroy({ children: true });
    townTex?.destroy(true);
  }

  /** Olvida lo horneado (otro planeta). */
  reset(): void {
    for (const b of this.baked.values()) b.rt.destroy(true);
    this.baked.clear();
    this.sigs.reset();
  }

  destroy(): void {
    this.reset();
    this.layer.removeFromParent();
    this.layer.destroy({ children: true });
  }
}

/** Una imagen RGBA del horneado como textura de un solo uso (sin la caché de Texture.from). */
function textureOf(img: Rgba): Texture {
  const canvas = document.createElement('canvas');
  canvas.width = img.width;
  canvas.height = img.height;
  const g = canvas.getContext('2d')!;
  const data = g.createImageData(img.width, img.height);
  data.data.set(img.rgba);
  g.putImageData(data, 0, 0);
  return new Texture({ source: new CanvasSource({ resource: canvas, scaleMode: 'nearest' }) });
}
