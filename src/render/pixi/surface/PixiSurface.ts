// La superficie de un planeta con tiles (render Pixi), con lo de encima del suelo (lo que se mueve,
// nubes, noche, luces, efectos) pintado por surfaceOverlay.ts igual que en el Canvas. El mapa se
// hornea por trozos (BakedChunks.ts) a los tamaños fijos de rules.surface.lod.bakeCells y se escala
// al zoom continuo; entre dos tamaños, el de más detalle se funde encima (`bakePlan`). Los trozos se
// repiten a lo ancho para que el mapa dé la vuelta.
// Encima, el agua animada: a 2 fotogramas por segundo, solo en las casillas que se ven. Si cambia
// de golpe una parte grande del mapa (BIG_CHANGE, como en el Canvas), los trozos de antes se copian
// y se funden encima del nuevo durante FADE_SECONDS.
import { Container, RenderTexture, Sprite, type Renderer } from 'pixi.js';
import { rules } from '../../../rules/config';
import type { SurfaceScene } from '../../surfaceScene';
import { PALETTE } from '../assets/Palette';
import type { TileAtlas } from '../assets/Atlas';
import { TILESET } from '../assets/Tileset';
import { BIG_CHANGE, FADE_SECONDS } from '../../surfaceFx';
import { bakePlan, lodAlpha } from '../../surfaceLod';
import { paintSurfaceOverlay, type OverlayDraw } from '../../surfaceOverlay';
import { PixiPainter } from '../region/PixiPainter';
import type { Globe } from '../../surfaceGlobe';
import { PixiBands } from './Bands';
import { PixiGlobe } from './GlobeMesh';
import { changedShare, dirtyChunks } from './chunks';
import { BakedChunks, placeChunks } from './BakedChunks';
import { shadeColor } from './Shading';
import { tileLooks, type TileLooks } from './tileLooks';

/** Lo que hace falta para dibujar la superficie en un fotograma. */
export interface SurfaceDraw {
  scene: SurfaceScene;
  planetId: number;
  mapSeed: number;
  /** Píxeles por casilla, borde de arriba del mapa y columna del borde izquierdo (decimal). */
  cell: number;
  top: number;
  scroll: number;
  /** Segundos de reloj real (anima el agua, también en pausa). */
  clock: number;
  shake: [number, number];
  viewW: number;
  viewH: number;
  /** En globo: dónde va, la columna de frente y la primera columna de la noche. */
  globe: { frame: Globe; center: number; night: number } | null;
  /** Lo de encima del suelo (vida, nubes, noche, luces, efectos), igual que en el Canvas. */
  overlay: OverlayDraw;
}

/** Brillo y transparencia del agua que se mueve encima del mar. */
const WATER_LIGHT = 1.35;
const WATER_ALPHA = 0.45;

export class PixiSurface {
  readonly root = new Container();
  private readonly chunksLayer = new Container();
  /** Los trozos de antes de un cambio grande, fundiéndose encima. */
  private readonly ghostLayer = new Container();
  private readonly waterLayer = new Container();
  private ghosts: RenderTexture[] = [];
  private ghostAt = -Infinity;
  private looks: TileLooks | null = null;
  private sceneKey = '';
  private planetId = -1;
  /** El suelo horneado a cada tamaño de rules.surface.lod.bakeCells que se ha usado. */
  private readonly baked = new Map<number, BakedChunks>();
  /** Tamaño de horneado de los trozos que se funden (si cambia el zoom, se dejan). */
  private ghostPx = 0;
  /** Lo de encima del suelo, con las mismas capas que el Canvas (surfaceOverlay.ts). */
  private readonly overlay: PixiPainter;
  /** Trozos rehorneados en el último fotograma (para el panel de rendimiento). */
  rebaked = 0;
  /** Modo ligero: las nubes no se mueven. */
  staticClouds = false;

  /** Los gigantes (bandas) y la vista de globo. */
  private readonly bands = new PixiBands();
  private readonly globe = new PixiGlobe();

  constructor(private readonly atlas: TileAtlas) {
    this.overlay = new PixiPainter(atlas);
    this.root.addChild(
      this.chunksLayer,
      this.ghostLayer,
      this.waterLayer,
      this.bands.root,
      this.globe.root,
      this.overlay.root,
    );
  }

  render(renderer: Renderer, d: SurfaceDraw): void {
    this.rebaked = 0;
    const { scene } = d;
    const banded = scene.map.banded;
    const flat = !d.globe && !banded;
    this.chunksLayer.visible = flat;
    this.ghostLayer.visible = flat;
    this.waterLayer.visible = flat;
    this.bands.root.visible = !d.globe && banded;
    this.globe.root.visible = !!d.globe;
    // En el globo solo se ven los colores, la sombra y la noche (como en el Canvas).
    this.overlay.root.visible = !d.globe;
    this.root.position.set(d.shake[0], d.shake[1]);
    if (d.globe) {
      this.globe.render({
        scene,
        globe: d.globe.frame,
        center: d.globe.center,
        night: d.globe.night,
      });
      return;
    }
    if (banded) {
      this.bands.render({
        scene,
        cell: d.cell,
        top: d.top,
        scroll: d.scroll,
        dayClock: d.overlay.dayClock,
        viewW: d.viewW,
        surface: rules.surface,
      });
    } else this.renderFlat(renderer, d);
    this.overlay.begin();
    paintSurfaceOverlay(
      this.overlay,
      this.staticClouds ? { ...d.overlay, staticClouds: true } : d.overlay,
    );
    this.overlay.end();
  }

  /** El suelo con tiles: trozos horneados al tamaño del plan, los de antes fundiéndose y el agua. */
  private renderFlat(renderer: Renderer, d: SurfaceDraw): void {
    const { scene } = d;
    const { cols, rows } = scene.map;
    const lod = rules.surface.lod;
    if (d.planetId !== this.planetId) {
      this.reset();
      this.planetId = d.planetId;
    }
    if (scene.key !== this.sceneKey || !this.looks) {
      this.looks = tileLooks({
        scene,
        seed: d.mapSeed,
        planetId: d.planetId,
        tileset: TILESET,
        palette: PALETTE,
        surface: rules.surface,
      });
      this.sceneKey = scene.key;
    }
    const looks = this.looks;
    const plan = bakePlan(d.cell, lod);
    const top = plan[plan.length - 1]!;
    if (top.px !== this.ghostPx) this.dropGhosts();
    this.rebaked = 0;
    for (const set of this.baked.values()) set.layer.visible = false;
    plan.forEach((step, order) => {
      let set = this.baked.get(step.px);
      if (!set) {
        set = new BakedChunks(step.px, this.atlas);
        this.baked.set(step.px, set);
      }
      // El de más detalle lleva el fundido de un cambio grande, como en el Canvas.
      if (step === top && set.sig) {
        const dirty = dirtyChunks(set.sig, looks.sig, cols, rows);
        if (dirty.size > 0 && changedShare(set.sig, looks.sig) >= BIG_CHANGE) {
          this.keepGhosts(renderer, set, dirty, d.clock);
        }
      }
      this.rebaked += set.update(renderer, looks, lod).size;
      // El de menos detalle debajo; solo se reordena cuando hace falta.
      if (set.layer.parent !== this.chunksLayer) this.chunksLayer.addChild(set.layer);
      if (this.chunksLayer.children[order] !== set.layer) {
        this.chunksLayer.setChildIndex(set.layer, order);
      }
      set.layer.visible = true;
      set.layer.alpha = step.alpha;
      set.place(d, cols, rows);
    });
    const fade = (d.clock - this.ghostAt) / FADE_SECONDS;
    if (fade >= 1 || fade < 0) this.dropGhosts();
    this.ghostLayer.alpha = Math.max(0, 1 - fade);
    placeChunks(this.ghostLayer, this.ghosts, d, cols, rows);
    this.drawWater(d, looks, lodAlpha('tiles', d.cell, lod));
  }

  /** Copia los trozos que van a cambiar, para fundirlos encima del nuevo. */
  private keepGhosts(
    renderer: Renderer,
    set: BakedChunks,
    dirty: ReadonlySet<number>,
    clock: number,
  ): void {
    this.dropGhosts();
    for (const c of dirty) {
      const rt = set.textures[c];
      if (!rt) continue;
      const copy = RenderTexture.create({
        width: rt.width,
        height: rt.height,
        scaleMode: 'nearest',
      });
      renderer.render({ container: new Sprite(rt), target: copy, clear: true });
      this.ghosts[c] = copy;
    }
    this.ghostAt = clock;
    this.ghostPx = set.px;
  }

  private dropGhosts(): void {
    for (const g of this.ghosts) g?.destroy(true);
    this.ghosts = [];
    this.ghostAt = -Infinity;
  }

  /** Olvida lo horneado (otro planeta). */
  reset(): void {
    this.dropGhosts();
    for (const set of this.baked.values()) set.destroy();
    this.baked.clear();
    this.looks = null;
    this.sceneKey = '';
  }

  /** El agua que se mueve: un tile de agua aclarado encima de cada casilla de mar que se ve. */
  private drawWater(d: SurfaceDraw, looks: TileLooks, shown: number): void {
    const pool = this.waterLayer.children as Sprite[];
    let used = 0;
    const frames = TILESET.water.frames;
    if (shown > 0 && frames.length > 0) {
      const frame = Math.floor(d.clock * TILESET.water.framesPerSecond) % frames.length;
      const tex = this.atlas.tile(frames[frame]!.replace(/^kenney:/, ''), d.cell);
      const { cols, rows } = looks;
      const first = Math.floor(d.scroll);
      const visibleCols = Math.ceil(d.viewW / d.cell) + 1;
      const j0 = Math.max(0, Math.floor(-d.top / d.cell));
      const j1 = Math.min(rows, Math.ceil((d.viewH - d.top) / d.cell));
      const xOff = -((((d.scroll % 1) + 1) % 1) * d.cell);
      for (let j = j0; j < j1 && tex; j++) {
        const y = d.top + j * d.cell;
        for (let v = 0; v < visibleCols; v++) {
          const i = (((first + v) % cols) + cols) % cols;
          const k = j * cols + i;
          if (!looks.water[k]) continue;
          let s = pool[used];
          if (!s) {
            s = new Sprite(tex);
            s.roundPixels = true;
            this.waterLayer.addChild(s);
          }
          used++;
          s.visible = true;
          s.texture = tex;
          s.position.set(Math.round(xOff + v * d.cell), y);
          s.setSize(d.cell, d.cell);
          s.tint = shadeColor(looks.fill[k]!, WATER_LIGHT);
          s.alpha = WATER_ALPHA * shown;
        }
      }
    }
    for (let i = used; i < pool.length; i++) pool[i]!.visible = false;
  }

  destroy(): void {
    this.reset();
    this.overlay.destroy();
    this.bands.destroy();
    this.globe.destroy();
    this.root.removeFromParent();
    this.root.destroy({ children: true });
  }
}
