// Duración de la órbita de un planeta (tercera ley de Kepler): años = UA^1,5 / masa^0,5, con la
// masa de lo que rodea en soles. Puro, con los números de rules.json (`planets.orbit`). Solo se
// enseña y mueve la animación: el juego avanza a saltos de miles de años, no vuelta a vuelta.
import type { Rules } from './config';

/** Años terrestres que tarda en dar una vuelta a `au` UA de una masa de `mass` soles. */
export function orbitalPeriodYears(au: number, mass: number, rules: Rules): number {
  const o = rules.planets.orbit;
  return Math.pow(Math.max(au, 0), o.auExponent) / Math.pow(Math.max(mass, 1e-6), o.massExponent);
}

/** Días terrestres de esa vuelta. */
export function orbitalPeriodDays(au: number, mass: number, rules: Rules): number {
  return orbitalPeriodYears(au, mass, rules) * rules.planets.orbit.daysPerYear;
}

/**
 * Cuánto más deprisa gira la animación alrededor de una estrella de `mass` soles que alrededor del
 * Sol a la misma distancia (√masa).
 */
export function orbitSpeedFactor(mass: number, rules: Rules): number {
  return Math.pow(Math.max(mass, 1e-6), rules.planets.orbit.massExponent);
}
