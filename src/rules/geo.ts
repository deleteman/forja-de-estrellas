// Vista geopolítica (fase 8, docs/gdd/13-interfaz.md): reglas puras de la influencia. Cada sistema
// de una civilización es una fuente con fuerza y radio (números en `rules.geo`); en cada punto
// manda la civilización que más influencia suma, y la zona sale disputada si la segunda se le
// acerca. Las fronteras salen curvas, como en un mapa de países.
import type { Rules } from './config';
import { stageIndex } from './life';

/** Un sistema de una civilización, visto como fuente de influencia. */
export interface GeoSource {
  civId: number;
  x: number;
  y: number;
  strength: number;
  /** Celdas hasta las que llega. */
  radius: number;
}

/** Quién manda en un punto: la dueña y, si está disputado, la rival. */
export interface GeoCell {
  civId: number;
  rival: number | null;
}

/**
 * Fuerza de un sistema: unos puntos por tenerlo (así uno reclamado sin planetas suyos también
 * cuenta), el logaritmo de su población y un punto por planeta suyo.
 */
export function systemStrength(population: number, planets: number, rules: Rules): number {
  const g = rules.geo;
  return (
    g.systemPoints + g.popWeight * Math.log10(1 + Math.max(0, population)) + g.planetPoints * planets
  );
}

/** Radio de influencia: la base, más por cada etapa desde `fromStage`, más con la fuerza. */
export function influenceRadius(strength: number, stage: number, rules: Rules): number {
  const g = rules.geo;
  const from = stageIndex(g.fromStage, rules);
  const extra = from >= 0 ? Math.max(0, stage - from) : 0;
  return g.baseCells + g.perStageCells * extra + g.strengthCells * strength;
}

/** Influencia de una fuente en (x, y): toda su fuerza en el centro, nada en su radio. */
export function influenceAt(s: GeoSource, x: number, y: number): number {
  const d = Math.hypot(s.x - x, s.y - y);
  return d >= s.radius ? 0 : s.strength * (1 - d / s.radius);
}

/**
 * Quién manda en (x, y): la civilización que más influencia suma entre todos sus sistemas. Donde
 * llegan las dos, la zona está disputada si la fuerza de la segunda (la de sus sistemas que llegan
 * aquí) es al menos `disputedShare` de la de la primera: así toda la zona compartida sale rayada,
 * no solo una línea en el medio. null si nadie llega.
 */
export function geoAt(
  sources: readonly GeoSource[],
  x: number,
  y: number,
  rules: Rules,
): GeoCell | null {
  const sums = new Map<number, number>();
  const power = new Map<number, number>();
  for (const s of sources) {
    const v = influenceAt(s, x, y);
    if (v <= 0) continue;
    sums.set(s.civId, (sums.get(s.civId) ?? 0) + v);
    power.set(s.civId, (power.get(s.civId) ?? 0) + s.strength);
  }
  let first = -1;
  let firstV = 0;
  let second = -1;
  let secondV = 0;
  for (const [civId, v] of sums) {
    if (v > firstV || (v === firstV && civId < first)) {
      second = first;
      secondV = firstV;
      first = civId;
      firstV = v;
    } else if (v > secondV) {
      second = civId;
      secondV = v;
    }
  }
  if (first < 0) return null;
  const p1 = power.get(first)!;
  const p2 = second >= 0 ? power.get(second)! : 0;
  const strong = Math.max(p1, p2);
  const disputed = second >= 0 && Math.min(p1, p2) >= strong * rules.geo.disputedShare;
  return { civId: first, rival: disputed ? second : null };
}
