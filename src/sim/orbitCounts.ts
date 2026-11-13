// Lo que los logros pueden pedir de las órbitas de los planetas (años de rules/orbit.ts): el año
// más corto y el más largo del universo, la vida en un planeta con un año como el nuestro y las
// parejas de planetas en resonancia. Puro.
import type { Rules } from '../rules/config';
import { planetYear } from './orbits';
import type { Planet } from './planets';
import { findBody, type World } from './state';

/** Años de cada planeta que sigue teniendo estrella. */
function years(world: World, rules: Rules): Array<{ p: Planet; years: number }> {
  const out: Array<{ p: Planet; years: number }> = [];
  for (const p of world.planets) {
    const host = findBody(world, p.hostId);
    if (host) out.push({ p, years: planetYear(world, rules, p, host) });
  }
  return out;
}

/** Días del año más corto (Infinity si no hay planetas). */
export function shortestYearDays(world: World, rules: Rules): number {
  const all = years(world, rules);
  if (!all.length) return Infinity;
  return Math.min(...all.map((y) => y.years)) * rules.planets.orbit.daysPerYear;
}

/** Años del año más largo (0 si no hay planetas). */
export function longestYearYears(world: World, rules: Rules): number {
  return Math.max(0, ...years(world, rules).map((y) => y.years));
}

/** Planetas con vida cuyo año dura como el nuestro (± `earthYearTolerance`). */
export function earthYearLives(world: World, rules: Rules): number {
  const tol = rules.planets.orbit.earthYearTolerance;
  return years(world, rules).filter((y) => y.p.life && Math.abs(y.years - 1) <= tol).length;
}

/** ¿Van estos dos años en una de las proporciones de `resonances`? */
export function inResonance(a: number, b: number, rules: Rules): boolean {
  const { resonances, resonanceTolerance } = rules.planets.orbit;
  if (a <= 0 || b <= 0) return false;
  const ratio = Math.max(a, b) / Math.min(a, b);
  return resonances.some(([n = 1, d = 1]) => Math.abs(ratio / (n / d) - 1) <= resonanceTolerance);
}

/** Parejas de planetas de una misma estrella con los años en resonancia. */
export function resonantPairs(world: World, rules: Rules): number {
  const byHost = new Map<number, number[]>();
  for (const y of years(world, rules)) {
    const list = byHost.get(y.p.hostId) ?? [];
    list.push(y.years);
    byHost.set(y.p.hostId, list);
  }
  let n = 0;
  for (const list of byHost.values()) {
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) if (inResonance(list[i]!, list[j]!, rules)) n++;
    }
  }
  return n;
}
