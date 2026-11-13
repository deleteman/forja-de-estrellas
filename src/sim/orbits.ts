// Lo que rodea un planeta: su estrella o, si gira alrededor de una pareja cerrada
// (`circumbinary`), las dos. La duración de la órbita sale de esa masa (rules/orbit.ts).
import { orbitalPeriodYears } from '../rules/orbit';
import type { Rules } from '../rules/config';
import type { Body } from './bodies';
import type { Planet } from './planets';
import { partnerOf, systemOf } from './starSystems';
import type { World } from './state';

/** Masa en soles de lo que rodea el planeta. */
export function orbitMass(world: World | undefined, p: Planet, host: Body): number {
  if (!p.circumbinary || !world) return host.mass;
  const sys = systemOf(world, host);
  const partner = sys && partnerOf(world, sys, host.id);
  return host.mass + (partner?.mass ?? 0);
}

/** Años terrestres que tarda el planeta en dar una vuelta. */
export function planetYear(world: World | undefined, rules: Rules, p: Planet, host: Body): number {
  return orbitalPeriodYears(p.distance, orbitMass(world, p, host), rules);
}
