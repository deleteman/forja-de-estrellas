// Lo que necesitan las capas de la escena para dibujar, sin saber con qué: el Canvas 2D de siempre
// (canvas/CanvasPainter.ts) o Pixi (pixi/region/PixiPainter.ts). Así cada capa se escribe una vez y
// los dos renders dibujan lo mismo (la paridad de docs/render-paridad.md sale de aquí). Coordenadas
// en píxeles de la resolución lógica; colores como hex #rrggbb (Pixi los ajusta a la paleta).
import type { GasGrid } from '../sim/gas';
import type { Camera } from './camera';
import type { TextAlign } from './font';

/** Una imagen hecha por código y guardada en caché (hoy, el disco con halo de una estrella). */
export interface StarSpriteSpec {
  color: string;
  radiusPx: number;
  light: number;
  haloScale: number;
}

/** En qué capa cae lo que se dibuja. Canvas las ignora; Pixi las separa (al halo le llegará el bloom). */
export type PaintLayer = 'base' | 'glow';

export interface Painter {
  /** Rectángulo relleno. alpha de 0 a 1. */
  rect(x: number, y: number, w: number, h: number, color: string, alpha?: number): void;
  /** Disco de estrella con halo, centrado en (cx, cy). */
  star(spec: StarSpriteSpec, cx: number, cy: number): void;
  /** Texto con la fuente 3 × 5; (x, y) es el borde superior. */
  text(text: string, x: number, y: number, color: string, align?: TextAlign): void;
  /** La niebla del gas, entera, colocada según la cámara. */
  gas(gas: GasGrid, camera: Camera): void;
  /** Cambia la capa de lo que venga después. */
  layer(layer: PaintLayer): void;
}
