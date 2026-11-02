// Recuentos sobre el estado que pueden pedir los logros (`{ "count": "<nombre>" }`).
// Un recuento nuevo es una entrada más en esta tabla.
import { isAliveStar } from './bodies';
import { biggestCivSystems, mostColonizedSystems } from './expansion';
import { elementCount, type World } from './state';

export const COUNTS: Record<string, (world: World) => number> = {
  stars_alive: (w) => w.bodies.filter(isAliveStar).length,
  elements: (w) => elementCount(w),
  planets: (w) => w.planets.length,
  planets_with_life: (w) => w.planets.filter((p) => p.life !== null).length,
  civs: (w) => w.civs.length,
  systems_of_biggest_civ: (w) => biggestCivSystems(w),
  colonized_systems_of_biggest_civ: (w) => mostColonizedSystems(w),
};

export function countOf(world: World, name: string): number {
  return COUNTS[name]?.(world) ?? 0;
}

/**
 * Valores del estado que pueden pedir los logros (`{ "state": "<nombre>" }`): `year`, y
 * `element:<z>` (1 si ese elemento ya existe en el universo). Sirve para el helio y el
 * hidrógeno, que están desde el Big Bang y nunca tienen evento de descubrimiento.
 */
export function stateOf(world: World, name: string): number {
  if (name === 'year') return world.year;
  const element = /^element:(\d+)$/.exec(name);
  if (element) return world.discovered[Number(element[1])] ? 1 : 0;
  return 0;
}
