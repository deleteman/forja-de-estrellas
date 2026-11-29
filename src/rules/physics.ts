// Reglas puras de la gravedad entre cuerpos: Newton suavizado, con un alcance máximo para que
// dos estrellas lejanas no acaben chocando solas (sección 3 del GDD).
import type { Rules } from './config';

/**
 * La masa con la que atrae un cuerpo en el mapa: la suya, salvo el agujero negro supermasivo, que
 * cuenta como `supermassive.gravityMass` (con sus millones de soles arrastraría el mapa entero).
 */
export function gravityMass(body: { mass: number; supermassive?: boolean }, rules: Rules): number {
  return body.supermassive ? rules.supermassive.gravityMass : body.mass;
}

/**
 * Cuánto más lejos llega la gravedad de un cuerpo de `mass` soles: masa ^ exponent, entre 1 (un
 * sol o menos: el alcance de siempre) y maxScale (un agujero negro enorme no atrae todo el mapa).
 */
export function reachScale(mass: number, rules: Rules): number {
  const r = rules.physics.reachByMass;
  return Math.min(r.maxScale, Math.max(1, Math.pow(Math.max(0, mass), r.exponent)));
}

/**
 * Casillas hasta las que llega entera la gravedad de un cuerpo de `mass` soles (gravityRange ×
 * reachScale). Hasta ahí una estrella captura a un planeta errante (sim/rogues.ts).
 */
export function fullGravityCells(mass: number, rules: Rules): number {
  return rules.physics.gravityRange * reachScale(mass, rules);
}

/** Casillas hasta las que llega algo de la gravedad de un cuerpo de `mass` soles. */
export function gravityLimit(mass: number, rules: Rules): number {
  const { gravityRange, gravityFade } = rules.physics;
  return (gravityRange + gravityFade) * reachScale(mass, rules);
}

/**
 * Cuánto de la atracción llega a `d` casillas: entera hasta gravityRange, se apaga en línea recta
 * durante gravityFade casillas y es 0 más allá. Los dos crecen con `mass` (la del más pesado de
 * la pareja, reachScale).
 */
export function gravityReach(d: number, rules: Rules, mass = 1): number {
  const s = reachScale(mass, rules);
  const range = rules.physics.gravityRange * s;
  const fade = rules.physics.gravityFade * s;
  if (d <= range) return 1;
  if (fade <= 0 || d >= range + fade) return 0;
  return 1 - (d - range) / fade;
}

/**
 * Factor k tal que la aceleración hacia el otro cuerpo es (dx, dy) · k · masa del otro:
 * G / (d² + ε²)^1,5 × alcance.
 */
export function gravityFactor(dx: number, dy: number, rules: Rules, mass = 1): number {
  const g = rules.physics.gravity * rules.laws.gravity;
  const d2 = dx * dx + dy * dy;
  const reach = gravityReach(Math.sqrt(d2), rules, mass);
  if (reach <= 0) return 0;
  const s2 = d2 + rules.physics.softening ** 2;
  return (g / (s2 * Math.sqrt(s2))) * reach;
}
