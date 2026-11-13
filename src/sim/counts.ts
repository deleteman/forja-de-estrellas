// Recuentos sobre el estado que pueden pedir los logros (`{ "count": "<nombre>" }`).
// Un recuento nuevo es una entrada más en esta tabla.
import { isAliveStar } from './bodies';
import { biggestCivSystems, mostColonizedSystems } from './expansion';
import { lawsAltered, type Laws } from '../rules/laws';
import { elementCount, type World } from './state';
import { rules as baseRules, type Rules } from '../rules/config';
import { earthYearLives, longestYearYears, resonantPairs, shortestYearDays } from './orbitCounts';

/** Planetas rocosos por dentro y gigantes por fuera de un sistema como el nuestro. */
const SOLAR = { rocky: 4, giants: 4 };

/**
 * Estrellas tipo Sol con un sistema como el nuestro (logro El de verdad): de dentro afuera, cuatro
 * rocosos y luego cuatro gigantes, ni uno más.
 */
export function solarSystems(world: World): number {
  let n = 0;
  for (const star of world.bodies) {
    if (star.type !== 'sunlike' || !isAliveStar(star)) continue;
    const order = world.planets
      .filter((p) => p.hostId === star.id)
      .sort((a, b) => a.distance - b.distance)
      .map((p) => p.cls);
    const want = [
      ...Array<string>(SOLAR.rocky).fill('rocky'),
      ...Array<string>(SOLAR.giants).fill('giant'),
    ];
    if (order.length === want.length && order.every((c, i) => c === want[i])) n++;
  }
  return n;
}

export const COUNTS: Record<string, (world: World, rules: Rules) => number> = {
  stars_alive: (w) => w.bodies.filter(isAliveStar).length,
  elements: (w) => elementCount(w),
  planets: (w) => w.planets.length,
  planets_with_life: (w) => w.planets.filter((p) => p.life !== null).length,
  civs: (w) => w.civs.length,
  systems_of_biggest_civ: (w) => biggestCivSystems(w),
  colonized_systems_of_biggest_civ: (w) => mostColonizedSystems(w),
  /** Cuerpos que ha habido (estrellas, restos y agujeros puestos): cada uno se lleva un id. */
  bodies_created: (w) => w.nextId - 1,
  solar_systems: (w) => solarSystems(w),
  /** Planetas con vida y un año como el nuestro (logro Año terrestre). */
  life_earth_years: (w, r) => earthYearLives(w, r),
  /** Parejas de planetas con los años en resonancia (logro Resonancia). */
  resonant_pairs: (w, r) => resonantPairs(w, r),
};

/**
 * Valores del estado que no son recuentos (`{ "state": "<nombre>" }`): el año más corto en días y
 * el más largo en años (rules/orbit.ts).
 */
const VALUES: Record<string, (world: World, rules: Rules) => number> = {
  shortest_year_days: (w, r) => shortestYearDays(w, r),
  longest_year_years: (w, r) => longestYearYears(w, r),
};

/** `rules` solo hace falta para lo que lee rules.json (las órbitas); si no, las de siempre. */
export function countOf(world: World, name: string, rules: Rules = baseRules): number {
  return COUNTS[name]?.(world, rules) ?? 0;
}

/**
 * Valores del estado que pueden pedir los logros (`{ "state": "<nombre>" }`):
 * - `year`;
 * - `element:<z>`: 1 si ese elemento ya existe en el universo (sirve para el helio y el
 *   hidrógeno, que están desde el Big Bang y nunca tienen evento de descubrimiento);
 * - `law:<id>`: el valor de una ley (los interruptores, 1 o 0);
 * - `law_held:<id>`: años desde que se cambió esa ley por última vez (o desde el principio);
 * - `laws_altered`: 1 si alguna ley no es la normal (`normal`, las de rules.json);
 * - `count:<nombre>`: un recuento de COUNTS (para mirarlo en el momento de un evento);
 * - los de VALUES: `shortest_year_days`, `longest_year_years`.
 */
export function stateOf(
  world: World,
  name: string,
  normal?: Laws,
  rules: Rules = baseRules,
): number {
  if (name === 'year') return world.year;
  const value = VALUES[name];
  if (value) return value(world, rules);
  if (name === 'laws_altered') return normal && lawsAltered(world.laws, normal) ? 1 : 0;
  const element = /^element:(\d+)$/.exec(name);
  if (element) return world.discovered[Number(element[1])] ? 1 : 0;
  const law = /^law:(\w+)$/.exec(name);
  if (law) return Number((world.laws as Record<string, unknown>)[law[1]!] ?? 0);
  const count = /^count:(\w+)$/.exec(name);
  if (count) return countOf(world, count[1]!, rules);
  const held = /^law_held:(\w+)$/.exec(name);
  if (held) return world.year - (world.lawSince[held[1]!] ?? 0);
  return 0;
}
