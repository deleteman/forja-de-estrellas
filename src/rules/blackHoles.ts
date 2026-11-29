// Tamaño de los agujeros negros: una sola curva para todos, del más pequeño (el que sale de una
// estrella de neutrones demasiado pesada) al supermasivo del centro de una galaxia. El disco
// negro, su anillo, la lente de Pixi y lo que dibujan Órbita y Atraer salen de aquí.
import type { Rules } from './config';

/**
 * Radio (celdas) de un agujero negro de `mass` soles. Crece con el logaritmo de la masa, de
 * `blackHoleSize.minCells` en `remnants.neutronToBlackHole` soles a `maxCells` en la masa del
 * supermasivo (`supermassive.mass`); fuera de ese tramo se queda en el tope.
 */
export function holeRadiusCells(mass: number, rules: Rules): number {
  const { minCells, maxCells } = rules.remnants.blackHoleSize;
  const lo = Math.log(rules.remnants.neutronToBlackHole);
  const hi = Math.log(rules.supermassive.mass);
  const k = hi > lo ? (Math.log(Math.max(mass, 1e-9)) - lo) / (hi - lo) : 1;
  return minCells + (maxCells - minCells) * Math.min(1, Math.max(0, k));
}

/** Radio (celdas) de la lente que deforma el fondo: `lensScale` veces el del disco. */
export function lensRadiusCells(mass: number, rules: Rules): number {
  return holeRadiusCells(mass, rules) * rules.remnants.blackHoleSize.lensScale;
}
