// Dónde cae el mapa de la superficie en pantalla y qué casilla hay bajo un punto: cuentas puras que
// comparten la vista (toques, interfaz) y los dos renders del suelo y de lo de encima.
import type { Rules, SurfaceRules } from '../rules/config';
import { VIEW_H } from './screen';

/**
 * Desde este tamaño de casilla el suelo lleva tiles (render Pixi); por debajo, solo color y
 * sombreado, como un minimapa.
 */
export const TILES_FROM_PX = 8;

/**
 * Desde este tamaño de casilla el suelo lleva al menos los bordes (costa tramada, espuma, hielo),
 * con los tiles reducidos; por debajo, solo color.
 */
export const EDGES_FROM_PX = 4;

/** Dónde va el mapa en pantalla con `cell` píxeles por casilla. */
export interface SurfaceLayout {
  cell: number;
  mapW: number;
  mapH: number;
  /** Fila de pantalla de la parte de arriba del mapa. */
  top: number;
}

/**
 * Si el mapa cabe de alto, va centrado; si no (zoom ×2), `panY` lo mueve sin dejar ver por
 * encima ni por debajo.
 */
export function surfaceLayout(cell: number, cols: number, rows: number, panY = 0): SurfaceLayout {
  const mapW = cols * cell;
  const mapH = rows * cell;
  const top =
    mapH <= VIEW_H
      ? Math.floor((VIEW_H - mapH) / 2)
      : Math.round(Math.max(VIEW_H - mapH, Math.min(0, panY)));
  return { cell, mapW, mapH, top };
}

/**
 * El zoom con el que se entra en un mapa de `cols` columnas: el primero con el que se ve al menos
 * tan ancho como el de un planeta (`planetCols`) al zoom más alejado. Una luna (96 columnas) entra
 * con las casillas el doble de grandes, y se ve del mismo tamaño que un planeta.
 */
export function startZoom(cells: readonly number[], cols: number, planetCols: number): number {
  const want = (cells[0] ?? 1) * planetCols;
  const i = cells.findIndex((c) => c * cols >= want);
  return i >= 0 ? i : Math.max(0, cells.length - 1);
}

/** Lleva un desplazamiento horizontal (en casillas) a [0, cols). */
export function wrapCols(x: number, cols: number): number {
  return ((x % cols) + cols) % cols;
}

/** Primera columna de la noche: medio planeta a oscuras que da una vuelta cada daySeconds. */
export function nightStart(time: number, rules: Rules, cols: number): number {
  return wrapCols((time / Math.max(1e-6, rules.surface.daySeconds)) * cols, cols);
}

/** ¿Es de noche en la columna i? */
export function isNightAt(i: number, start: number, cols: number): boolean {
  return wrapCols(i - start, cols) < cols / 2;
}

/** El punto del mapa (casillas con decimales) bajo un punto de la pantalla, o null si fuera. */
export function tilePoint(
  sx: number,
  sy: number,
  layout: SurfaceLayout,
  scroll: number,
  cols: number,
  rows: number,
): [number, number] | null {
  const y = (sy - layout.top) / layout.cell;
  if (y < 0 || y >= rows) return null;
  return [wrapCols(sx / layout.cell + scroll, cols), y];
}

/** La casilla bajo un punto de la pantalla (null si cae fuera del mapa). */
export function tileAt(
  sx: number,
  sy: number,
  layout: SurfaceLayout,
  scroll: number,
  cols: number,
  rows: number,
): number | null {
  const j = Math.floor((sy - layout.top) / layout.cell);
  if (j < 0 || j >= rows) return null;
  const i = Math.floor(wrapCols(sx / layout.cell + scroll, cols));
  return j * cols + i;
}

/**
 * Columna del borde izquierdo de la banda `band` de un gigante en el momento `time`: cada banda
 * corre a su velocidad, unas hacia un lado y otras hacia el otro.
 */
export function bandScroll(
  band: number,
  scroll: number,
  time: number,
  cols: number,
  s: Pick<SurfaceRules, 'bandSpeed'>,
): number {
  const speed = s.bandSpeed * (1 + (band % 3) * 0.5) * (band % 2 ? -1 : 1);
  return scroll + time * speed * cols;
}
