// Escala de la vista de sistema: las órbitas van de 0,3 a 30 UA (× √L), así que se dibujan en
// escala logarítmica para que quepan todas. Funciones puras, sin dibujar.
import type { Rules } from '../rules/config';
import type { Planet } from '../sim/planets';
import { orbitSpeedFactor } from '../rules/orbit';
import { planetRadiusPx } from './planetLook';
import type { OrbitPhases } from './orbitPhases';

export interface SystemFrame {
  cx: number;
  cy: number;
  /** Radio en píxeles de la órbita más cercana posible y de la más lejana. */
  rMin: number;
  rMax: number;
  /** √L con que nació la estrella: las distancias se miden en unidades de ella. */
  scale: number;
  /** Cuánto crecen planetas y estrella con el zoom (sin zoom, 1). */
  bodyScale?: number;
  /** Aumento de la vista (sin zoom, 1): las lunas se reparten según él (render/moonView.ts). */
  zoom?: number;
  /** Masa de la estrella en soles: alrededor de una pequeña se gira más despacio (sin ella, 1). */
  mass?: number;
  /** Giro recordado de cada planeta (sin él, el ángulo puro, que salta si cambia la velocidad). */
  phases?: OrbitPhases;
}

/** Radio en píxeles de un planeta en la vista, con el zoom. */
export function planetPx(p: Planet, f: SystemFrame): number {
  return Math.round(planetRadiusPx(p) * (f.bodyScale ?? 1));
}

/** Más allá de rMax + EJECT_MARGIN_PX, soltar un planeta lo expulsa del sistema. */
export const EJECT_MARGIN_PX = 10;

function logRange(rules: Rules): [number, number] {
  return [Math.log(rules.planets.innerAU * 0.5), Math.log(rules.planets.outerAU * 1.3)];
}

/** Radio en píxeles de una distancia en UA (con tope en los bordes de la vista). */
export function radiusForDistance(d: number, f: SystemFrame, rules: Rules): number {
  const [lo, hi] = logRange(rules);
  const t = (Math.log(Math.max(d, 1e-12) / f.scale) - lo) / (hi - lo);
  return f.rMin + (f.rMax - f.rMin) * Math.min(1, Math.max(0, t));
}

/** Distancia en UA de un radio en píxeles; Infinity si cae fuera del sistema. */
export function distanceForRadius(r: number, f: SystemFrame, rules: Rules): number {
  if (r > f.rMax + EJECT_MARGIN_PX) return Infinity;
  const [lo, hi] = logRange(rules);
  const t = Math.min(1, Math.max(0, (r - f.rMin) / (f.rMax - f.rMin)));
  return f.scale * Math.exp(lo + t * (hi - lo));
}

/**
 * Ángulo de un planeta (Kepler): las órbitas de dentro más deprisa y, a la misma distancia en la
 * vista, más despacio alrededor de una estrella pequeña (√masa). Ninguno pasa de
 * `planets.orbit.maxTurnsPerSecond`: los muy cercanos irían tan deprisa que no se podrían tocar.
 */
export function orbitTurnsPerSecond(p: Planet, f: SystemFrame, rules: Rules): number {
  const inner = rules.planets.innerAU * f.scale;
  const o = rules.planets.orbit;
  const speed = rules.planets.orbitSpeed * orbitSpeedFactor(f.mass ?? 1, rules);
  const kepler = speed * Math.pow(inner / Math.max(p.distance, 1e-12), o.auExponent);
  return Math.min(kepler, o.maxTurnsPerSecond);
}

/** Ángulo de un planeta. Con `f.phases` y un planeta de verdad (con id), sin saltos. */
export function planetAngle(p: Planet, orbitClock: number, f: SystemFrame, rules: Rules): number {
  const speed = orbitTurnsPerSecond(p, f, rules);
  const turns =
    f.phases && p.id !== undefined ? f.phases.turns(p.id, speed, orbitClock) : orbitClock * speed;
  return p.angle + turns * Math.PI * 2;
}

export function planetPosition(
  p: Planet,
  orbitClock: number,
  f: SystemFrame,
  rules: Rules,
): [number, number] {
  const r = radiusForDistance(p.distance, f, rules);
  const a = planetAngle(p, orbitClock, f, rules);
  return [f.cx + Math.cos(a) * r, f.cy + Math.sin(a) * r];
}
