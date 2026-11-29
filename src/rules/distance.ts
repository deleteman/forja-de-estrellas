// Distancias para la regla de medir (fase 9): reglas puras. Entre cuerpos sueltos, la distancia
// en celdas por `map.lightYearsPerCell`; entre dos estrellas del mismo sistema, su separación en
// UA (el mapa agranda las órbitas para que se vean, así que ahí las celdas no dicen la verdad).
import type { Rules } from './config';

/** Años luz entre dos puntos del mapa (en celdas). */
export function lightYearsBetween(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  rules: Rules,
): number {
  return Math.hypot(bx - ax, by - ay) * rules.map.lightYearsPerCell;
}

/** Lo que hace falta de un miembro de un sistema: su nivel y su separación en UA. */
export interface MemberOrbit {
  level: number;
  sepAU: number;
}

/**
 * Separación en UA entre dos estrellas del mismo sistema. Las dos de la pareja central están a
 * su `sepAU`; si una es de un nivel de fuera, manda la de fuera (gira a al menos
 * `hierarchyFactor` veces lo de dentro, así que lo de dentro casi no cambia la cifra).
 */
export function memberSeparationAU(a: MemberOrbit, b: MemberOrbit): number {
  const outer = a.level >= b.level ? a : b;
  return outer.sepAU;
}
