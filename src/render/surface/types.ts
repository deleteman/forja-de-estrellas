// Cada cosa que se ve en la superficie (volcán, bosque, campos, ciudad, peces...) es un módulo
// con esta forma, registrado en registry.ts: su textura en la imagen de fondo, lo que dibuja en
// cada fotograma y qué es si se toca. Añadir una es un archivo más y una entrada en la tabla.
import type { Painter, PixelCtx } from '../painter';
import type { SceneFrame, SurfaceScene } from '../surfaceScene';
import type { TownsEnv } from './buildings';
import type { FaunaView } from './fauna';

/** Un píxel dentro de la casilla que se está pintando (x, y en píxeles de la imagen). */
export type Dot = (x: number, y: number, color: string) => void;

/**
 * Lado máximo (px) del punto de un animal que se mueve en grupo (peces, manadas). Sin tope crecía
 * con el zoom (`unit` = casilla / 4) y de cerca eran cuadrados de 8 px sobre el mar. Desde la capa
 * `people` cada grupo a la vista pasa a ser individuos (fauna.ts) y su punto ya no se pinta.
 */
export const CREATURE_DOT_MAX = 2;

/** El lado del punto de un animal con el `unit` del zoom. */
export function creatureDot(unit: number): number {
  return Math.max(1, Math.min(unit, CREATURE_DOT_MAX));
}

/** Lo que tiene a mano quien dibuja en un fotograma. */
export interface DrawEnv {
  ctx: PixelCtx;
  /**
   * El suelo lleva tiles (Pixi con casillas de 8 px o más): lo que ya sale en el tile (el icono de
   * la ciudad) no se repite encima, y lo que tenga tile propio (barco, humo) lo pide a `painter`.
   */
  tiled: boolean;
  painter?: Painter;
  scene: SurfaceScene;
  frame: SceneFrame;
  time: number;
  isNight(col: number): boolean;
  /** Tamaño de un «píxel» del dibujo según el zoom. */
  unit: number;
  /** Un puntito a (dx, dy) casillas del centro de la casilla k (repetido si el mapa da la vuelta). */
  at(k: number, dx: number, dy: number, color: string, size?: number): void;
  shimmerShare: number;
  /** El plano de los pueblos, si la capa `towns` se ve (ver buildings.ts). */
  towns?: TownsEnv;
  /** Los animales de cerca, si la capa `people` se ve (fauna.ts). */
  fauna?: FaunaView;
}

/** Para describir lo tocado: nombres de civilizaciones y ciudades, y cuánto se perdona al dedo. */
export interface DescribeEnv {
  civName(id: number): string | undefined;
  cityName(tile: number): string;
  /** Distancia (en casillas) a la que un toque todavía acierta a algo que se mueve. */
  reach: number;
}

/** Bajo la noche (lo que vive) o encima (las luces). */
export type DrawLayer = 'under' | 'over';

export interface SurfaceEntity {
  id: string;
  /** Lo que dibuja son luces (ventanas, farolas): en Pixi se suman a lo de debajo. */
  glow?: boolean;
  /** Pinta la textura de la casilla k con `px` píxeles de lado; true si era suya. */
  paintTile?(scene: SurfaceScene, k: number, px: number, dot: Dot): boolean;
  /**
   * Con tiles (Pixi): el color de la casilla k en vez del de su bioma y si lleva el objeto del
   * bioma (p. ej. el volcán: el color de la ladera y el icono solo en la cima); null si no es suya.
   */
  tileLook?(scene: SurfaceScene, k: number): { fill: string; prop: boolean } | null;
  layer?: DrawLayer;
  draw?(env: DrawEnv): void;
  /** Qué hay en (x, y), en casillas con decimales, en el momento `time`; null si nada suyo. */
  describe?(
    scene: SurfaceScene,
    x: number,
    y: number,
    time: number,
    env: DescribeEnv,
  ): string | null;
}

/** Distancia en casillas entre dos puntos del mapa (da la vuelta a lo ancho). */
export function wrapDistance(ax: number, ay: number, bx: number, by: number, cols: number): number {
  let dx = Math.abs(ax - bx) % cols;
  if (dx > cols / 2) dx = cols - dx;
  return Math.hypot(dx, ay - by);
}

/** ¿Algún puntito de un grupo (centro en la casilla k + desplazamientos) cae a `reach` de (x, y)? */
export function hitsGroup(
  k: number,
  dots: ReadonlyArray<readonly [number, number]>,
  x: number,
  y: number,
  cols: number,
  reach: number,
): boolean {
  const cx = (k % cols) + 0.5;
  const cy = Math.floor(k / cols) + 0.5;
  return dots.some(([dx, dy]) => wrapDistance(cx + dx, cy + dy, x, y, cols) <= reach);
}

/** La casilla bajo (x, y). */
export function tileOf(scene: SurfaceScene, x: number, y: number): number | null {
  const { cols, rows } = scene.map;
  const j = Math.floor(y);
  if (j < 0 || j >= rows) return null;
  return j * cols + (((Math.floor(x) % cols) + cols) % cols);
}

const tileCache = new WeakMap<SurfaceScene, Map<string, number[]>>();

/** Las casillas de la escena que cumplen `test`, calculadas una vez por escena. */
export function sceneTiles(
  scene: SurfaceScene,
  key: string,
  test: (k: number) => boolean,
): number[] {
  let byKey = tileCache.get(scene);
  if (!byKey) tileCache.set(scene, (byKey = new Map()));
  let list = byKey.get(key);
  if (!list) {
    list = [];
    for (let k = 0; k < scene.map.biome.length; k++) if (test(k)) list.push(k);
    byKey.set(key, list);
  }
  return list;
}
