// Los estilos de superficie de las lunas, por id (data/moons.json `surface.styles` dice cuál usa
// cada tipo). Añadir uno es un módulo nuevo y una entrada aquí.
import { MOONS, type MoonRules } from '../moons';
import { craterSurface } from './craters';
import { iceSurface } from './ice';
import { sulfurSurface } from './sulfur';
import type { MoonSurfaceStyle } from './types';

export const MOON_SURFACES: Record<string, MoonSurfaceStyle> = {
  [iceSurface.id]: iceSurface,
  [craterSurface.id]: craterSurface,
  [sulfurSurface.id]: sulfurSurface,
};

/** El estilo de superficie de un tipo de planeta (null: la superficie de siempre). */
export function moonSurfaceStyle(type: string, m: MoonRules = MOONS): MoonSurfaceStyle | null {
  const id = m.surface.styles[type];
  return id ? (MOON_SURFACES[id] ?? null) : null;
}

/** Tamaño del mapa de una luna. */
export function moonSurfaceSize(m: MoonRules = MOONS): { cols: number; rows: number } {
  return { cols: m.surface.cols, rows: m.surface.rows };
}
