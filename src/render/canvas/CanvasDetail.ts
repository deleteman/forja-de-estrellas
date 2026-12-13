// El suelo de cerca a 48 px en el Canvas: las mismas cuentas que DetailChunks de Pixi (detailPlan.ts:
// solo los trozos que se ven, `perFrame` por fotograma, como mucho `maxChunks` guardados; firmas con
// los pueblos de ChunkSigs), pero cada trozo se compone en píxeles (detailCompose.ts) y se guarda en
// un lienzo que se copia escalado. Las hojas se cargan la primera vez que hacen falta; hasta entonces
// (y en Node) no se pinta nada y queda el mapa de colores de debajo.
import type { SurfaceLod, SurfaceRules } from '../../rules/config';
import { PALETTE } from '../pixi/assets/Palette';
import { TILESET } from '../pixi/assets/Tileset';
import {
  detailAlpha,
  planDetail,
  visibleDetail,
  type BakedDetail,
  type DetailView,
} from '../pixi/surface/detailPlan';
import { ChunkSigs, type DetailTowns } from '../pixi/surface/detailTowns';
import { tileLooks, type TileLooks } from '../pixi/surface/tileLooks';
import type { SurfaceScene } from '../surfaceScene';
import type { Frozen } from '../surfaceWeather';
import { loadDetailPixels, type DetailPixels } from '../surface/detailPixels';
import { composeDetailChunk } from './detailCompose';

type Board = OffscreenCanvas | HTMLCanvasElement;

interface Baked extends BakedDetail {
  canvas: Board;
}

function board(w: number, h: number): Board | null {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

export interface CanvasDetailFrame {
  scene: SurfaceScene;
  seed: number;
  planetId: number;
  view: DetailView;
  surface: SurfaceRules;
  towns: DetailTowns['env'] | null;
  /** El hielo del invierno ahora (surfaceWeather.ts `frozenTiles`): va en el suelo dibujado. */
  frozen?: Frozen;
}

export class CanvasDetail {
  private sheets: DetailPixels | null = null;
  private loading = false;
  private readonly baked = new Map<number, Baked>();
  private readonly sigs = new ChunkSigs();
  private looks: TileLooks | null = null;
  private looksOf: SurfaceScene | null = null;
  private looksIce = '';
  private frame = 0;

  /**
   * Pinta los trozos que se ven (horneando los que faltan, con su tope) y devuelve cuánto se ve el
   * suelo a 48 px (0 si no se pinta): con eso la capa de encima funde el suelo liso de los pueblos.
   */
  draw(ctx: CanvasRenderingContext2D, f: CanvasDetailFrame): number {
    const lod: SurfaceLod = f.surface.lod;
    const d = lod.detail;
    const alpha = detailAlpha(f.view.cell, d);
    if (alpha <= 0 || f.scene.map.banded) return 0;
    if (!this.sheets) {
      this.load();
      return 0;
    }
    const ice = f.frozen?.key ?? '';
    if (this.looksOf !== f.scene || this.looksIce !== ice) {
      this.looks = tileLooks({
        scene: f.scene,
        seed: f.seed,
        planetId: f.planetId,
        tileset: TILESET,
        palette: PALETTE,
        surface: f.surface,
        ...(f.frozen?.key ? { frozen: f.frozen.mask } : {}),
      });
      this.looksOf = f.scene;
      this.looksIce = ice;
    }
    const looks = this.looks!;
    const { cols, rows } = looks;
    const towns = f.towns ? { scene: f.scene, env: f.towns } : null;
    const spots = visibleDetail(f.view, cols, rows, d.chunk);
    const seen = spots.map((s) => s.chunk);
    const sigs = this.sigs.update(looks.sig, cols, rows, d.chunk, seen, towns);
    const plan = planDetail(seen, this.baked, sigs, d);
    if (!plan.show) return 0;
    this.frame++;
    for (const c of plan.evict) this.baked.delete(c);
    for (const c of plan.bake) {
      const ct = this.sigs.townsAt(c, towns, d.chunk);
      const img = composeDetailChunk(
        this.sheets,
        looks,
        c,
        d.chunk,
        towns ? { ct, stageIds: towns.env.stageIds } : null,
      );
      const canvas = board(img.width, img.height);
      const g = canvas?.getContext('2d') as CanvasRenderingContext2D | null | undefined;
      if (!canvas || !g) return 0;
      const data = g.createImageData(img.width, img.height);
      data.data.set(img.rgba);
      g.putImageData(data, 0, 0);
      this.baked.set(c, { canvas, sig: sigs[c]!, used: this.frame });
    }
    const prevAlpha = ctx.globalAlpha;
    const prevSmooth = ctx.imageSmoothingEnabled;
    ctx.globalAlpha = prevAlpha * alpha;
    ctx.imageSmoothingEnabled = false;
    let drawn = false;
    for (const s of spots) {
      const b = this.baked.get(s.chunk);
      if (!b) continue;
      b.used = this.frame;
      ctx.drawImage(b.canvas, s.x, s.y, s.w, s.h);
      drawn = true;
    }
    ctx.globalAlpha = prevAlpha;
    ctx.imageSmoothingEnabled = prevSmooth;
    return drawn ? alpha : 0;
  }

  private load(): void {
    if (this.loading || typeof document === 'undefined') return;
    this.loading = true;
    loadDetailPixels()
      .then((px) => (this.sheets = px))
      .catch(() => (this.loading = false));
  }

  /** Olvida lo horneado (otro planeta). Las hojas se quedan. */
  reset(): void {
    this.baked.clear();
    this.sigs.reset();
    this.looks = null;
    this.looksOf = null;
    this.looksIce = '';
  }
}
