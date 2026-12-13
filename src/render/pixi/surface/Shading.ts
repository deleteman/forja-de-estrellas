// Sombreado de la superficie por relieve: cada nivel tiene su luz (el mar profundo más oscuro, la
// montaña más clara) y, encima, la ladera: con la luz desde el noroeste, una casilla más alta que
// su vecina del noroeste mira a la luz y sale más clara; una más baja, más oscura. Los números
// están en data/tileset.json (shading). Puro: no importa pixi.js.
import { LEVELS, type SurfaceLevel } from '../../../rules/surface';
import type { ShadingDef } from '../assets/Tileset';
import { neighborAt } from './Autotile';

/** Luz de un nivel de relieve. */
export function levelLight(level: SurfaceLevel, s: ShadingDef): number {
  return s.levels[level] ?? 1;
}

/** Factor de luz de una casilla de nivel `level` cuya vecina del noroeste es de nivel `nw`. */
export function shadeFactor(level: SurfaceLevel, nw: SurfaceLevel | null, s: ShadingDef): number {
  const rise = nw === null ? 0 : LEVELS.indexOf(level) - LEVELS.indexOf(nw);
  const f = levelLight(level, s) * (1 + s.slope * rise);
  return Math.min(s.max, Math.max(s.min, f));
}

/** Factor de luz de cada casilla de un mapa, dado el nivel de cada una. */
export function shadeMap(
  levels: readonly SurfaceLevel[],
  cols: number,
  rows: number,
  s: ShadingDef,
): Float32Array {
  const out = new Float32Array(cols * rows);
  for (let k = 0; k < out.length; k++) {
    const n = neighborAt(k, -1, -1, cols, rows);
    out[k] = shadeFactor(levels[k]!, n === null ? null : levels[n]!, s);
  }
  return out;
}

/** Un color 0xrrggbb multiplicado por un factor de luz (cada canal, con tope en 255). */
export function shadeColor(color: number, f: number): number {
  const ch = (shift: number) => Math.min(255, Math.round(((color >> shift) & 0xff) * f));
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}

/** Un color 0xrrggbb aclarado hacia el blanco: t = 0 lo deja, t = 1 es blanco. */
export function lightenColor(color: number, t: number): number {
  const ch = (shift: number) => {
    const c = (color >> shift) & 0xff;
    return Math.round(c + (255 - c) * t);
  };
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}

/**
 * Transparencia para que una capa que multiplica por `color` oscurezca `dark` (0..1, lo que se
 * pierde de luz, de media entre los tres canales) como la noche del Canvas, que pone negro encima
 * con esa transparencia. Al multiplicar con transparencia a, cada canal queda por 1 − a·(1 − c).
 */
export function multiplyAlpha(dark: number, color: number): number {
  const mean = (((color >> 16) & 255) + ((color >> 8) & 255) + (color & 255)) / (3 * 255);
  if (mean >= 1) return 0;
  return Math.max(0, Math.min(1, dark / (1 - mean)));
}
