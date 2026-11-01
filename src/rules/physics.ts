// Reglas puras de la gravedad entre cuerpos: Newton suavizado, con un alcance máximo para que
// dos estrellas lejanas no acaben chocando solas (sección 3 del GDD).
import type { Rules } from './config';

/**
 * Cuánto de la atracción llega a `d` casillas: entera hasta gravityRange, se apaga en línea recta
 * durante gravityFade casillas y es 0 más allá.
 */
export function gravityReach(d: number, rules: Rules): number {
  const { gravityRange, gravityFade } = rules.physics;
  if (d <= gravityRange) return 1;
  if (gravityFade <= 0 || d >= gravityRange + gravityFade) return 0;
  return 1 - (d - gravityRange) / gravityFade;
}

/**
 * Factor k tal que la aceleración hacia el otro cuerpo es (dx, dy) · k · masa del otro:
 * G / (d² + ε²)^1,5 × alcance.
 */
export function gravityFactor(dx: number, dy: number, rules: Rules): number {
  const g = rules.physics.gravity * rules.laws.gravity;
  const d2 = dx * dx + dy * dy;
  const reach = gravityReach(Math.sqrt(d2), rules);
  if (reach <= 0) return 0;
  const s2 = d2 + rules.physics.softening ** 2;
  return (g / (s2 * Math.sqrt(s2))) * reach;
}
