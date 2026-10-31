// Reglas puras de las estrellas: qué tipo sale de cada masa y cómo de grande se dibuja.
import type { Rules, StarBand } from './config';

export type StarType = string;

/**
 * Tipo de estrella según las bandas de rules.json. Cada banda cubre [máximo anterior, max):
 * 0,08 exactos ya es enana roja, 0,0799 es enana marrón.
 */
export function starTypeForMass(mass: number, bands: StarBand[]): StarType {
  for (const band of bands) {
    if (mass < band.max) return band.type;
  }
  const last = bands[bands.length - 1];
  if (!last) throw new Error('rules.stars.bands está vacío');
  return last.type;
}

/** Masa mínima para encender una estrella (la ley de la gravedad la divide). */
export function ignitionMass(rules: Rules): number {
  return rules.stars.ignitionMass / rules.laws.gravity;
}

/** Píxeles (sin zoom) que ocupa una celda del mapa: 96 × 64 celdas llenan 384 × 256. */
export const CELL_PX = 4;

/** Radio en celdas: radiusBase × masa^radiusExponent píxeles, con tope en radiusMax píxeles. */
export function starRadius(mass: number, rules: Rules): number {
  const s = rules.stars;
  const px = Math.min(s.radiusMax, s.radiusBase * Math.pow(Math.max(mass, 0), s.radiusExponent));
  return Math.max(0.5, px) / CELL_PX;
}
