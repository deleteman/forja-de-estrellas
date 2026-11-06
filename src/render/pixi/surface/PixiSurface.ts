// La superficie de un planeta con tiles (render Pixi), con lo de encima del suelo (lo que se mueve,
// nubes, noche, luces, efectos) pintado por surfaceOverlay.ts igual que en el Canvas. El mapa se hornea por trozos de
// CHUNK × CHUNK casillas, cada uno en su textura, y solo se rehornean los trozos con alguna casilla
// cambiada (firma de tileLooks). Los trozos se repiten a lo ancho para que el mapa dé la vuelta.
// Encima, el agua animada: a 2 fotogramas por segundo, solo en las casillas que se ven. Si cambia
// de golpe una parte grande del mapa (BIG_CHANGE, como en el Canvas), los trozos de antes se copian
// y se funden encima del nuevo durante FADE_SECONDS.
import { Container, RenderTexture, Sprite, Texture, type Renderer } from 'pixi.js';
import { rules } from '../../../rules/config';
import type { SurfaceScene } from '../../surfaceScene';
import { PALETTE } from '../assets/Palette';
import type { TileAtlas } from '../assets/Atlas';
import { TILESET } from '../assets/Tileset';
import { BIG_CHANGE, FADE_SECONDS } from '../../surfaceFx';
import { EDGES_FROM_PX, TILES_FROM_PX } from '../../surfaceLayout';
import { paintSurfaceOverlay, type OverlayDraw } from '../../surfaceOverlay';
import { PixiPainter } from '../region/PixiPainter';
import type { Globe } from '../../surfaceGlobe';
import { PixiBands } from './Bands';
import { PixiGlobe } from './GlobeMesh';
import { CHUNK, changedShare, chunkGrid, chunkTiles, dirtyChunks } from './chunks';
import { shadeColor } from './Shading';
import { EDGE_FOAM, tileLooks, type TileLooks } from './tileLooks';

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
  private bakedSig: Uint32Array | null = null;
  private bakedCell = 0;
  private planetId = -1;
  private textures: RenderTexture[] = [];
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

  /** El suelo con tiles: trozos horneados, los de antes fundiéndose y el agua. */
  private renderFlat(renderer: Renderer, d: SurfaceDraw): void {
    const { scene } = d;
    const { cols, rows } = scene.map;
    if (d.planetId !== this.planetId || d.cell !== this.bakedCell) {
      this.reset();
      this.planetId = d.planetId;
      this.bakedCell = d.cell;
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
    const dirty = dirtyChunks(this.bakedSig, looks.sig, cols, rows);
    if (this.bakedSig && dirty.size > 0 && changedShare(this.bakedSig, looks.sig) >= BIG_CHANGE) {
      this.keepGhosts(renderer, dirty, d.clock);
    }
    for (const c of dirty) this.bake(renderer, c, looks, d.cell);
    this.rebaked = dirty.size;
    this.bakedSig = looks.sig;
    this.place(this.chunksLayer, this.textures, d, cols, rows);
    const fade = (d.clock - this.ghostAt) / FADE_SECONDS;
    if (fade >= 1 || fade < 0) this.dropGhosts();
    this.ghostLayer.alpha = Math.max(0, 1 - fade);
    this.place(this.ghostLayer, this.ghosts, d, cols, rows);
    this.drawWater(d, looks);
  }

  /** Copia los trozos que van a cambiar, para fundirlos encima del nuevo. */
  private keepGhosts(renderer: Renderer, dirty: ReadonlySet<number>, clock: number): void {
    this.dropGhosts();
    for (const c of dirty) {
      const rt = this.textures[c];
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
  }

  private dropGhosts(): void {
    for (const g of this.ghosts) g?.destroy(true);
    this.ghosts = [];
    this.ghostAt = -Infinity;
  }

  /** Olvida lo horneado (otro planeta u otro zoom). */
  reset(): void {
    this.dropGhosts();
    for (const t of this.textures) t?.destroy(true);
    this.textures = [];
    this.bakedSig = null;
    this.looks = null;
    this.sceneKey = '';
    this.chunksLayer.removeChildren().forEach((c) => c.destroy());
  }

  private bake(renderer: Renderer, chunk: number, looks: TileLooks, cell: number): void {
    const { cols, rows } = looks;
    const { across } = chunkGrid(cols, rows);
    const ci = chunk % across;
    const cj = Math.floor(chunk / across);
    const w = Math.min(CHUNK, cols - ci * CHUNK) * cell;
    const h = Math.min(CHUNK, rows - cj * CHUNK) * cell;
    let rt = this.textures[chunk];
    if (!rt) {
      rt = RenderTexture.create({ width: w, height: h, scaleMode: 'nearest' });
      this.textures[chunk] = rt;
    }
    const tiles = new Container();
    const withEdges = cell >= EDGES_FROM_PX;
    const withProps = cell >= TILES_FROM_PX;
    const add = (tex: Texture, x: number, y: number, tint: number, sw = cell, sh = cell) => {
      const s = new Sprite(tex);
      s.position.set(x, y);
      s.setSize(sw, sh);
      s.tint = tint;
      s.roundPixels = true;
      tiles.addChild(s);
    };
    for (const k of chunkTiles(chunk, cols, rows)) {
      const x = ((k % cols) - ci * CHUNK) * cell;
      const y = (Math.floor(k / cols) - cj * CHUNK) * cell;
      add(Texture.WHITE, x, y, looks.fill[k]!);
      if (!withEdges) continue;
      if (looks.edgeRow[k]! >= 0 && looks.edge[k]) {
        add(this.atlas.edge(looks.edgeRow[k]!, looks.edge[k]!, cell), x, y, looks.edgeTint[k]!);
      }
      if (looks.foam[k])
        add(this.atlas.edge(EDGE_FOAM, looks.foam[k]!, cell), x, y, PALETTE.color('water.foam'));
      const p = looks.prop[k]!;
      if (p >= 0 && withProps) {
        const tex = this.atlas.tile(looks.props[p]!, cell);
        if (tex) {
          const s = new Sprite(tex);
          s.anchor.set(0.5);
          s.position.set(x + cell / 2, y + cell / 2);
          s.setSize(cell, cell);
          s.rotation = (looks.propRot[k]! * Math.PI) / 2;
          s.tint = looks.propTint[k]!;
          s.roundPixels = true;
          tiles.addChild(s);
        }
      }
      const b = looks.border[k]!;
      if (b) {
        const tint = looks.borderTint[k]!;
        if (b & 1) add(Texture.WHITE, x, y, tint, cell, 1);
        if (b & 2) add(Texture.WHITE, x + cell - 1, y, tint, 1, cell);
        if (b & 4) add(Texture.WHITE, x, y + cell - 1, tint, cell, 1);
        if (b & 8) add(Texture.WHITE, x, y, tint, 1, cell);
      }
    }
    renderer.render({ container: tiles, target: rt, clear: true });
    tiles.destroy({ children: true });
  }

  /** Coloca los trozos (repetidos a lo ancho) según el giro y el desplazamiento vertical. */
  private place(
    layer: Container,
    textures: readonly (RenderTexture | undefined)[],
    d: SurfaceDraw,
    cols: number,
    rows: number,
  ): void {
    const { across, down } = chunkGrid(cols, rows);
    const mapW = cols * d.cell;
    const x0 = -Math.round((((d.scroll % cols) + cols) % cols) * d.cell);
    const copies = Math.ceil((d.viewW - x0) / mapW);
    const needed = across * down * copies;
    const sprites = layer.children as Sprite[];
    while (sprites.length < needed) {
      const s = new Sprite();
      s.roundPixels = true;
      layer.addChild(s);
    }
    let i = 0;
    for (let copy = 0; copy < copies; copy++) {
      for (let c = 0; c < across * down; c++) {
        const s = sprites[i++]!;
        const rt = textures[c];
        s.visible = !!rt;
        if (!rt) continue;
        if (s.texture !== rt) s.texture = rt;
        s.position.set(
          x0 + copy * mapW + (c % across) * CHUNK * d.cell,
          d.top + Math.floor(c / across) * CHUNK * d.cell,
        );
      }
    }
    for (; i < sprites.length; i++) sprites[i]!.visible = false;
  }

  /** El agua que se mueve: un tile de agua aclarado encima de cada casilla de mar que se ve. */
  private drawWater(d: SurfaceDraw, looks: TileLooks): void {
    const pool = this.waterLayer.children as Sprite[];
    let used = 0;
    const frames = TILESET.water.frames;
    if (d.cell >= TILES_FROM_PX && frames.length > 0) {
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
          s.alpha = WATER_ALPHA;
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
