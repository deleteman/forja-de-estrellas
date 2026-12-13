// Zoom continuo de la superficie (fase 11, anexo 2 §1): cuentas puras del tamaño de la casilla en
// pantalla, del ancla bajo el dedo y de qué capas se ven a cada tamaño (con fundido). Los números
// están en rules.surface.lod. Lo usan la vista (los dos renders) y el horneado de Pixi.
import type { SurfaceLayer, SurfaceLod } from '../rules/config';
import { surfaceLayout, wrapCols } from './surfaceLayout';

/**
 * Lo que se ve de una capa con casillas de `cell` píxeles: 0 por debajo de su tamaño / fade, 1
 * desde su tamaño y una rampa entre medias.
 */
export function lodAlpha(layer: SurfaceLayer, cell: number, lod: SurfaceLod): number {
  const full = lod.layers[layer];
  const start = full / Math.max(1, lod.fade);
  if (cell >= full) return 1;
  if (cell <= start) return 0;
  return (cell - start) / (full - start);
}

/**
 * ¿Manda el reloj cercano (fase 11, hito 3)? Desde que las personas se ven enteras (capa `people`):
 * el reloj sale del mismo número que la capa, nunca de uno aparte.
 */
export function closeClockOn(cell: number, lod: SurfaceLod): boolean {
  return cell >= lod.layers.people;
}

/** ¿Se ve algo de la capa a este tamaño? */
export function lodOn(layer: SurfaceLayer, cell: number, lod: SurfaceLod): boolean {
  return lodAlpha(layer, cell, lod) > 0;
}

/**
 * Tamaños de casilla posibles en un mapa de `cols` columnas: uno más estrecho que el de un planeta
 * (`planetCols`, una luna) sube el mínimo para verse al menos igual de ancho.
 */
export function cellRange(
  cols: number,
  planetCols: number,
  lod: SurfaceLod,
): { min: number; max: number } {
  const min = lod.minCell * Math.max(1, planetCols / Math.max(1, cols));
  return { min, max: Math.max(min, lod.maxCell) };
}

/** Lleva un tamaño de casilla a lo que permite el mapa. */
export function clampCell(cell: number, cols: number, planetCols: number, lod: SurfaceLod): number {
  const { min, max } = cellRange(cols, planetCols, lod);
  return Math.min(max, Math.max(min, cell));
}

/** El tamaño con el que se entra en un mapa (una luna entra igual de ancha que un planeta). */
export function startCell(cols: number, planetCols: number, lod: SurfaceLod): number {
  return clampCell(lod.startCell * (planetCols / Math.max(1, cols)), cols, planetCols, lod);
}

/** Dónde mira la vista: columna del borde izquierdo, desplazamiento vertical y casilla. */
export interface SurfaceCam {
  cell: number;
  scroll: number;
  panY: number;
}

/**
 * Cambia la casilla a `cell` dejando quieto bajo el punto de pantalla (sx, sy) el punto del mapa
 * que había. El vertical se ajusta después a lo que deja surfaceLayout (no se ve fuera del mapa).
 */
export function zoomCamAt(
  cam: SurfaceCam,
  sx: number,
  sy: number,
  cell: number,
  cols: number,
  rows: number,
): SurfaceCam {
  const before = surfaceLayout(cam.cell, cols, rows, cam.panY);
  const tx = cam.scroll + sx / cam.cell;
  const ty = (sy - before.top) / cam.cell;
  const panY = sy - ty * cell;
  return {
    cell,
    scroll: wrapCols(tx - sx / cell, cols),
    panY: surfaceLayout(cell, cols, rows, panY).top,
  };
}

/** Un tamaño de horneado del suelo y lo que se ve de él. */
export interface BakeStep {
  px: number;
  alpha: number;
}

/**
 * Qué horneados del suelo dibuja Pixi a este tamaño: el más pequeño de bakeCells que llega a la
 * casilla y, mientras las capas que trae ese horneado se están fundiendo, el anterior debajo.
 */
export function bakePlan(cell: number, lod: SurfaceLod): BakeStep[] {
  const sizes = lod.bakeCells;
  let i = sizes.findIndex((s) => s >= cell);
  if (i < 0) i = sizes.length - 1;
  const px = sizes[i] ?? cell;
  const prev = i > 0 ? sizes[i - 1]! : 0;
  let alpha = 1;
  for (const layer of Object.keys(lod.layers) as SurfaceLayer[]) {
    const from = lod.layers[layer];
    if (from > prev && from <= px) alpha = Math.min(alpha, lodAlpha(layer, cell, lod));
  }
  if (alpha >= 1 || i === 0) return [{ px, alpha: 1 }];
  if (alpha <= 0) return [{ px: prev, alpha: 1 }];
  return [
    { px: prev, alpha: 1 },
    { px, alpha },
  ];
}
