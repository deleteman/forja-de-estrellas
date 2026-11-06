// El render de la escena (región, sistema, superficie) como interfaz, con dos implementaciones: el
// Canvas 2D de siempre y Pixi (WebGL). La interfaz (HUD, fichas, pantallas, avisos) no pasa por
// aquí: se dibuja siempre en Canvas 2D, en un lienzo transparente encima (docs/MIGRACION.md).
// Mientras dure la migración, las vistas que Pixi aún no dibuja (la superficie) se piden como
// `canvas` y las sigue pintando el lienzo de la interfaz.
import type { Rules } from '../rules/config';
import type { SimEvent } from '../sim/events';
import type { World } from '../sim/world';
import type { Painter } from './painter';
import type { SurfaceDraw } from './pixi/surface/PixiSurface';
import type { RegionDraw } from './region/drawRegion';
import type { SystemScene, SystemView } from './screens/systemView';

export type RendererKind = 'canvas' | 'pixi';

/** Lo que hace falta para dibujar un fotograma de la escena. */
export type SceneFrame =
  | (RegionDraw & {
      view: 'region';
      /** Sacudida de pantalla, en píxeles. */
      shake: [number, number];
      /** Si está abierto el panel de rendimiento. */
      perf: boolean;
    })
  | {
      view: 'system';
      world: World;
      rules: Rules;
      clock: number;
      orbitClock: number;
      /** La vista (con su estado) y lo que enseña en este fotograma. */
      system: Pick<SystemView, 'paint'>;
      scene: SystemScene;
      perf: boolean;
    }
  /** El suelo de la superficie con tiles (solo Pixi; lo demás lo pinta el lienzo de encima). */
  | (SurfaceDraw & { view: 'surface'; perf: boolean })
  /** Una vista que Pixi aún no dibuja: el lienzo de la interfaz la pinta entera. */
  | { view: 'canvas' };

/** Pinta la vista de sistema con un Painter (lo mismo para los dos renders). */
export function paintSystemFrame(p: Painter, f: Extract<SceneFrame, { view: 'system' }>): void {
  f.system.paint(p, f.scene, f.world, f.rules, f.clock, f.orbitClock);
}

/** Números para el panel de rendimiento (tecla `f`). null = este render no lo sabe medir. */
export interface RenderStats {
  /** Nombre corto del render y su API («PIXI WEBGL2», «CANVAS»). */
  label: string;
  drawCalls: number | null;
  /** Memoria de texturas en bytes. */
  textureBytes: number | null;
  /** Trozos de superficie rehorneados en el último segundo (desde la sesión 4). */
  rebakes: number | null;
}

export interface SceneRenderer {
  readonly kind: RendererKind;
  /** Resolución lógica nueva (la misma que VIEW_W × VIEW_H). */
  resize(w: number, h: number): void;
  /** Cada evento de la simulación (efectos, fogonazos, alarmas). */
  onEvent(e: SimEvent): void;
  render(frame: SceneFrame): void;
  stats(): RenderStats;
  destroy(): void;
}
