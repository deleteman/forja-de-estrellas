// Render de la escena con PixiJS 8 (WebGL; WebGPU si no hay WebGL). Crea el renderer sobre su propio
// lienzo, debajo del de la interfaz, y dibuja la vista activa en el PixelStage. La región se dibuja
// con las mismas capas que el Canvas (region/drawRegion.ts) y la de sistema con SystemView.paint,
// las dos a través de PixiPainter, y encima de la región van sus shaders (RegionShaders: brillo,
// lente, ondas). La superficie, con tiles (PixiSurface).
import { autoDetectRenderer, type BitmapText, type Filter, type Renderer } from 'pixi.js';
import type { SimEvent } from '../../sim/events';
import {
  paintSystemFrame,
  type RenderStats,
  type SceneFrame,
  type SceneRenderer,
} from '../Renderer';
import { drawRegion } from '../region/drawRegion';
import { debugTextY } from '../ui/hud';
import { pixelText } from './assets/Fonts';
import { PALETTE } from './assets/Palette';
import { PixelStage } from './pipeline/PixelStage';
import { countDrawCalls, textureMemory, type DrawCallCounter } from './pipeline/drawCalls';
import { PixiPainter } from './region/PixiPainter';
import { TileAtlas } from './assets/Atlas';
import { PixiSurface } from './surface/PixiSurface';
import { RegionShaders } from './region/RegionShaders';
import { createPaletteFilter } from './pipeline/PaletteFilter';
import type { QualityMode } from '../quality';

export class PixiRenderer implements SceneRenderer {
  readonly kind = 'pixi' as const;
  private readonly stage: PixelStage;
  private readonly label: BitmapText;
  private readonly region = new PixiPainter();
  /** Celdas de gas rehechas en el último segundo. */
  private rebakes = 0;
  private rebakeWindow = { count: 0, since: 0 };
  private readonly draws: DrawCallCounter | null;
  private lastDraws = 0;
  private readonly apiName: string;

  private readonly surface: PixiSurface;
  /** Lente de los agujeros negros, ondas de choque y pulsos del brillo de la región. */
  private readonly shaders: RegionShaders;
  private mode: QualityMode = 'normal';
  private paletteFilter: Filter | null = null;

  private constructor(
    private readonly renderer: Renderer,
    atlas: TileAtlas,
  ) {
    this.surface = new PixiSurface(atlas);
    this.shaders = new RegionShaders(this.region.root);
    this.stage = new PixelStage(renderer.width, renderer.height);
    const gl = (renderer as { gl?: WebGLRenderingContext }).gl;
    this.draws = gl ? countDrawCalls(gl) : null;
    const version = (renderer as { context?: { webGLVersion?: number } }).context?.webGLVersion;
    this.apiName = gl ? `WEBGL${version ?? ''}` : renderer.name.toUpperCase();
    // Una línea con la fuente pixel de Pixi bajo la versión: se ve con el panel de rendimiento y
    // sirve para comparar la BitmapFont con el texto del Canvas 2D justo encima.
    this.label = pixelText(`PIXI ${this.apiName}`, 'ui.dim');
    this.label.visible = false;
    this.stage.scene.addChild(this.region.root, this.surface.root, this.label);
  }

  /** Crea el renderer sobre `canvas`, a la resolución lógica w × h. */
  static async create(canvas: HTMLCanvasElement, w: number, h: number): Promise<PixiRenderer> {
    const renderer = await autoDetectRenderer({
      canvas,
      width: w,
      height: h,
      resolution: 1,
      autoDensity: false,
      antialias: false,
      roundPixels: true,
      preference: 'webgl',
      background: PALETTE.color('space.bg'),
    });
    return new PixiRenderer(renderer, await TileAtlas.load());
  }

  resize(w: number, h: number): void {
    this.renderer.resize(w, h);
    this.stage.resize(w, h);
  }

  onEvent(e: SimEvent): void {
    this.shaders.onEvent(e);
  }

  /**
   * Calidad (render/quality.ts): en modo ligero no hay brillo, ni lente, ni ondas, ni filtro de
   * paleta, y las nubes no se mueven. El filtro de paleta, además, se puede apagar aparte.
   */
  setQuality(mode: QualityMode, paletteFilter: boolean): void {
    const light = mode === 'light';
    this.mode = mode;
    this.shaders.enabled = !light;
    this.region.bloomOn = !light;
    this.surface.staticClouds = light;
    if (!light && paletteFilter) {
      this.paletteFilter ??= createPaletteFilter();
      this.stage.setFilters([this.paletteFilter]);
    } else {
      this.stage.setFilters(null);
    }
  }

  render(frame: SceneFrame): void {
    // Una vista que todavía pinta el Canvas 2D la tapa entera: no hace falta dibujar debajo.
    if (frame.view === 'canvas') return;
    this.draws?.reset();
    const onSurface = frame.view === 'surface';
    this.surface.root.visible = onSurface;
    this.region.root.visible = !onSurface;
    if (frame.view === 'surface') {
      this.surface.render(this.renderer, frame);
      this.countRebakes(this.surface.rebaked, frame.clock);
      this.drawLabel(frame.perf);
      this.stage.render(this.renderer, PALETTE.color('space.bg'));
      this.lastDraws = this.draws?.count ?? 0;
      return;
    }
    this.region.begin();
    if (frame.view === 'system') {
      this.region.root.position.set(0, 0);
      this.region.root.filters = null;
      this.region.bloomBoost = 0;
      this.region.gasDirty = 0;
      paintSystemFrame(this.region, frame);
    } else {
      this.region.root.position.set(frame.shake[0], frame.shake[1]);
      const fx = {
        bodies: frame.world.bodies,
        rules: frame.rules,
        camera: frame.camera,
        clock: frame.clock,
        viewW: this.stage.width,
        viewH: this.stage.height,
      };
      this.region.bloomBoost = this.shaders.render(fx);
      drawRegion(this.region, frame);
      this.shaders.paint(this.region, fx);
    }
    this.region.end();
    this.countRebakes(this.region.gasDirty, frame.clock);
    this.drawLabel(frame.perf);
    this.stage.render(this.renderer, PALETTE.color('space.bg'));
    this.lastDraws = this.draws?.count ?? 0;
  }

  private drawLabel(perf: boolean): void {
    this.label.visible = perf;
    if (!perf) return;
    this.label.x = this.stage.width - 3 - this.label.width;
    this.label.y = debugTextY() + 16;
  }

  /** Rehorneos por segundo: celdas de gas en la región, trozos de suelo en la superficie. */
  private countRebakes(cells: number, clock: number): void {
    const w = this.rebakeWindow;
    w.count += cells;
    if (clock - w.since >= 1) {
      this.rebakes = Math.round(w.count / (clock - w.since));
      w.count = 0;
      w.since = clock;
    }
  }

  stats(): RenderStats {
    const managed = (this.renderer.texture as { managedTextures?: readonly unknown[] })
      .managedTextures as
      readonly ({ pixelWidth: number; pixelHeight: number } | null)[] | undefined;
    // Pixi deja huecos (null) en la lista donde estaban las texturas destruidas.
    const textureBytes = managed ? textureMemory(managed) : null;
    return {
      label: `PIXI ${this.apiName}${this.mode === 'light' ? ' LIGERO' : ''}`,
      drawCalls: this.draws ? this.lastDraws : null,
      textureBytes,
      rebakes: this.rebakes,
    };
  }

  destroy(): void {
    this.shaders.destroy();
    this.paletteFilter?.destroy();
    this.region.destroy();
    this.surface.destroy();
    this.stage.destroy();
    this.renderer.destroy();
  }
}
