// La superficie de un planeta con tiles (render Pixi), con lo de encima del suelo (lo que se mueve,
// nubes, noche, luces, efectos) pintado por surfaceOverlay.ts igual que en el Canvas. El mapa se
// hornea por trozos (BakedChunks.ts) a los tamaños fijos de rules.surface.lod.bakeCells y se escala
// al zoom continuo; entre dos tamaños, el de más detalle se funde encima (`bakePlan`). Los trozos se
// repiten a lo ancho para que el mapa dé la vuelta.
// Encima, desde lod.detail, el suelo de cerca a 48 px (DetailChunks.ts), solo de lo que se ve.
// Encima, el agua animada (las olas de art/terreno/agua.png, reducidas de lejos): a 2 fotogramas por
// segundo, solo en las casillas que se ven. Si cambia
// de golpe una parte grande del mapa (BIG_CHANGE, como en el Canvas), los trozos de antes se copian
// y se funden encima del nuevo durante FADE_SECONDS.
import { Container, RenderTexture, Sprite, type Renderer, type Texture } from 'pixi.js';
import { rules } from '../../../rules/config';
import type { SurfaceScene } from '../../surfaceScene';
import { PALETTE } from '../assets/Palette';
import type { TileAtlas } from '../assets/Atlas';
import { TILESET } from '../assets/Tileset';
import { BIG_CHANGE, FADE_SECONDS } from '../../surfaceFx';
import { bakePlan, lodAlpha } from '../../surfaceLod';
import { paintSurfaceOverlay, townsEnv, type OverlayDraw } from '../../surfaceOverlay';
import { PixiPainter } from '../region/PixiPainter';
import type { Globe } from '../../surfaceGlobe';
import { PixiBands } from './Bands';
import { PixiGlobe } from './GlobeMesh';
import { changedShare, dirtyChunks, visibleChunks } from './chunks';
import { BakedChunks, placeChunks } from './BakedChunks';
import { DetailChunks } from './DetailChunks';
import { detailAlpha } from './detailPlan';
import { pairColumns } from './detailLooks';
import { shadeColor } from './Shading';
import { tileLooks, type TileLooks } from './tileLooks';
import { frozenTiles } from '../../surfaceWeather';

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

export class PixiSurface {
  readonly root = new Container();
  private readonly chunksLayer = new Container();
  /** Los trozos de antes de un cambio grande, fundiéndose encima. */
  private readonly ghostLayer = new Container();
  private readonly waterLayer = new Container();
  /** El suelo de cerca a 48 px. */
  private readonly detail: DetailChunks;
  private ghosts: RenderTexture[] = [];
  private ghostAt = -Infinity;
  private looks: TileLooks | null = null;
  private sceneKey = '';
  /** El hielo del invierno con el que se hicieron los `looks` (clave de surfaceWeather.ts). */
  private iceKey = '';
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
  /** Cuánto se ve el suelo de los pueblos horneado a 48 px (lo que el overlay ya no pinta liso). */
  private townBaked = 0;

  /** Los gigantes (bandas) y la vista de globo. */
  private readonly bands = new PixiBands();
  private readonly globe = new PixiGlobe();

  constructor(private readonly atlas: TileAtlas) {
    this.overlay = new PixiPainter(atlas);
    this.detail = new DetailChunks(atlas);
    this.root.addChild(
      this.chunksLayer,
      this.ghostLayer,
      this.detail.layer,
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
    this.detail.layer.visible = flat;
    this.waterLayer.visible = flat;
    this.bands.root.visible = !d.globe && banded;
    this.globe.root.visible = !!d.globe;
    // En el globo solo se ven los colores, la sombra y la noche (como en el Canvas).
    this.overlay.root.visible = !d.globe;
    this.root.position.set(d.shake[0], d.shake[1]);
    this.townBaked = 0;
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
    paintSurfaceOverlay(this.overlay, {
      ...d.overlay,
      townBaked: this.townBaked,
      // El hielo del invierno ya va en el suelo horneado (tileLooks con frozenTiles).
      seasonsInGround: 1,
      ...(this.staticClouds ? { staticClouds: true } : {}),
    });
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
    // El hielo del invierno va en el suelo dibujado, como un bioma más (cambia a saltos).
    const frozen = frozenTiles(scene, d.overlay.dayClock, rules);
    if (scene.key !== this.sceneKey || frozen.key !== this.iceKey || !this.looks) {
      this.looks = tileLooks({
        scene,
        seed: d.mapSeed,
        planetId: d.planetId,
        tileset: TILESET,
        palette: PALETTE,
        surface: rules.surface,
        ...(frozen.key ? { frozen: frozen.mask } : {}),
      });
      this.sceneKey = scene.key;
      this.iceKey = frozen.key;
    }
    const looks = this.looks;
    const plan = bakePlan(d.cell, lod);
    const top = plan[plan.length - 1]!;
    if (top.px !== this.ghostPx) this.dropGhosts();
    this.rebaked = 0;
    for (const set of this.baked.values()) set.layer.visible = false;
    const visible = visibleChunks(d, cols, rows);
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
      this.rebaked += set.update(renderer, looks, lod, visible).size;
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
    const near = detailAlpha(d.cell, lod.detail);
    const towns = townsEnv(d.overlay);
    this.detail.render(renderer, looks, d, near, lod, towns ? { scene, env: towns } : null);
    this.townBaked = this.detail.layer.visible ? near : 0;
    this.rebaked += this.detail.rebaked;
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
    this.detail.reset();
    this.looks = null;
    this.sceneKey = '';
    this.iceKey = '';
  }

  /**
   * El agua que se mueve encima de cada casilla de mar que se ve: las olas de art/terreno/agua.png
   * (a 48 px o reducidas a la casilla), la sombra con el color del mar oscurecido y la luz de su rol
   * (tileset.json `detail`), y las que entran por la costa. Se funde con la capa `tiles` (`shown`).
   */
  private drawWater(d: SurfaceDraw, looks: TileLooks, shown: number): void {
    const pool = this.waterLayer.children as Sprite[];
    let used = 0;
    const put = (tex: Texture, x: number, y: number, tint: number) => {
      let s = pool[used];
      if (!s) {
        s = new Sprite(tex);
        s.roundPixels = true;
        this.waterLayer.addChild(s);
      }
      used++;
      s.visible = true;
      s.texture = tex;
      s.position.set(x, y);
      s.setSize(d.cell, d.cell);
      s.tint = tint;
      s.alpha = shown;
    };
    const def = TILESET.detail;
    if (shown > 0 && def.waterFrames > 0) {
      const tick = Math.floor(d.clock * TILESET.water.framesPerSecond);
      const frame = tick % def.waterFrames;
      const px = Math.ceil(d.cell);
      const waveShade = this.atlas.waterDetail(frame, 0, px);
      const waveLight = this.atlas.waterDetail(frame, 1, px);
      const light = PALETTE.color(def.waterLight);
      const { cols, rows } = looks;
      const first = Math.floor(d.scroll);
      const visibleCols = Math.ceil(d.viewW / d.cell) + 1;
      const j0 = Math.max(0, Math.floor(-d.top / d.cell));
      const j1 = Math.min(rows, Math.ceil((d.viewH - d.top) / d.cell));
      const xOff = -((((d.scroll % 1) + 1) % 1) * d.cell);
      for (let j = j0; j < j1; j++) {
        const y = d.top + j * d.cell;
        for (let v = 0; v < visibleCols; v++) {
          const i = (((first + v) % cols) + cols) % cols;
          const k = j * cols + i;
          const x = Math.round(xOff + v * d.cell);
          if (!looks.water[k]) {
            this.coastWaves(looks, k, frame, px, (tex, tint) => put(tex, x, y, tint));
            continue;
          }
          put(waveShade, x, y, shadeColor(looks.fill[k]!, def.waterShade));
          put(waveLight, x, y, light);
        }
      }
    }
    for (let i = used; i < pool.length; i++) pool[i]!.visible = false;
  }

  /**
   * Las olas del mar que entra por la costa en una casilla de tierra (parejas con `waves`),
   * recortadas por su borde y con el color del mar vecino: se mueven igual que el mar de al lado.
   */
  private coastWaves(
    looks: TileLooks,
    k: number,
    frame: number,
    px: number,
    put: (tex: Texture, tint: number) => void,
  ): void {
    const def = TILESET.detail;
    const P = def.pairs.length;
    const light = PALETTE.color(def.waterLight);
    def.pairs.forEach((pair, p) => {
      const value = pair.waves ? looks.detail.pairs[k * P + p]! : 0;
      if (!value) return;
      const sea = looks.detail.pairTint[k * P + p]!;
      for (const col of pairColumns(value)) {
        put(this.atlas.clippedWaves(p, frame, 0, col, px), shadeColor(sea, def.waterShade));
        put(this.atlas.clippedWaves(p, frame, 1, col, px), light);
      }
    });
  }

  destroy(): void {
    this.reset();
    this.detail.destroy();
    this.overlay.destroy();
    this.bands.destroy();
    this.globe.destroy();
    this.root.removeFromParent();
    this.root.destroy({ children: true });
  }
}
