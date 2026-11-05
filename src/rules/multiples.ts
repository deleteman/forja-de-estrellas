// Reglas puras de las estrellas múltiples: cuántas salen de una nube, cómo se reparten la masa,
// a qué separación giran, dónde caben planetas y cómo se pasan gas o se acercan en espiral.
// Los números al azar (0..1) los pone quien llama, con el generador del mundo.
import type { Rules } from './config';
import { reachScale } from './physics';

/**
 * Cuántas estrellas salen de una protoestrella de `mass` soles: 1, o 2 con splitChance (si llega
 * a minSplitMass), y una más por cada extraRoll < extraChance seguido, hasta maxStars.
 */
export function starCount(
  mass: number,
  splitRoll: number,
  extraRolls: readonly number[],
  rules: Rules,
): number {
  const m = rules.multiples;
  if (mass < m.minSplitMass || splitRoll >= m.splitChance) return 1;
  let n = 2;
  for (const r of extraRolls) {
    if (n >= m.maxStars || r >= m.extraChance) break;
    n++;
  }
  return n;
}

/** Reparte `total` soles en tantas estrellas como pesos: la primera pesa 1, las demás entre
 * massShareMin y 1. Devuelve las masas de mayor a menor. */
export function splitMasses(total: number, rolls: readonly number[], rules: Rules): number[] {
  const min = rules.multiples.massShareMin;
  const weights = [1, ...rolls.map((r) => min + (1 - min) * r)];
  const sum = weights.reduce((s, w) => s + w, 0);
  return weights.map((w) => (total * w) / sum).sort((a, b) => b - a);
}

/** Separación al azar de la pareja central, en escala logarítmica entre sepAU[0] y sepAU[1]. */
export function coreSeparation(roll: number, rules: Rules): number {
  const lo = rules.multiples.sepAU[0] ?? 1;
  const hi = rules.multiples.sepAU[1] ?? lo;
  return lo * Math.pow(hi / lo, roll);
}

/** Separación al azar de una pareja cerrada: entre sepAU[0] y closeAU, en escala logarítmica. */
export function closeSeparation(roll: number, rules: Rules): number {
  const lo = Math.min(rules.multiples.sepAU[0] ?? 0.1, rules.multiples.closeAU);
  return lo * Math.pow(rules.multiples.closeAU / lo, roll);
}

/** Separación de una estrella de fuera: la pedida, pero al menos hierarchyFactor × la de dentro. */
export function outerSeparation(innerAU: number, wantedAU: number, rules: Rules): number {
  return Math.max(wantedAU, innerAU * rules.multiples.hierarchyFactor);
}

/** ¿Es una pareja cerrada (planetas alrededor de las dos)? */
export function isClosePair(sepAU: number, rules: Rules): boolean {
  return sepAU <= rules.multiples.closeAU;
}

/** Radio en casillas del mapa de un nivel: el real o el mínimo para que se vea. */
export function mapRadiusCells(sepAU: number, level: number, rules: Rules): number {
  const m = rules.multiples;
  return Math.max(sepAU / rules.map.cellAU, m.mapMinCells + level * m.mapLevelCells);
}

/** Radianes por segundo real de un nivel: los de fuera giran más despacio (Kepler aproximado). */
export function turnRate(level: number, rules: Rules): number {
  return (2 * Math.PI * rules.multiples.turnsPerSecond) / Math.pow(level + 1, 1.5);
}

/** Distancia de cada estrella de la pareja al centro de masas: la ligera, más lejos. */
export function pairRadii(sep: number, massA: number, massB: number): [number, number] {
  const total = massA + massB;
  if (total <= 0) return [sep / 2, sep / 2];
  return [(sep * massB) / total, (sep * massA) / total];
}

/** Límites de órbita de los planetas en UA: [mínimo, máximo]. */
export interface OrbitLimits {
  minAU: number;
  maxAU: number;
}

/** Planetas alrededor de las dos estrellas de una pareja cerrada. */
export function circumbinaryLimits(sepAU: number, nextAU: number, rules: Rules): OrbitLimits {
  const m = rules.multiples;
  return { minAU: m.pTypeFactor * sepAU, maxAU: m.sTypeFactor * nextAU };
}

/** Planetas alrededor de una sola estrella, con su compañera más cercana a `nearestAU`. */
export function singleStarLimits(nearestAU: number, rules: Rules): OrbitLimits {
  return { minAU: 0, maxAU: rules.multiples.sTypeFactor * nearestAU };
}

export function orbitAllowed(distanceAU: number, limits: OrbitLimits): boolean {
  return distanceAU >= limits.minAU && distanceAU <= limits.maxAU;
}

/** Soles que pasan de la donante en `years` años, sin dejarla por debajo de minDonorMass. */
export function transferAmount(years: number, donorMass: number, rules: Rules): number {
  const m = rules.multiples;
  return Math.max(0, Math.min((m.transferPerMy * years) / 1e6, donorMass - m.minDonorMass));
}

/** Separación tras `years` años de espiral (dos cadáveres que se acercan). */
export function inspiralSeparation(sepAU: number, years: number, rules: Rules): number {
  return sepAU * Math.exp((-rules.multiples.inspiralPerMy * years) / 1e6);
}

/** Años que faltan para que una pareja en espiral llegue a mergeAU y choque. */
export function inspiralYearsLeft(sepAU: number, rules: Rules): number {
  const m = rules.multiples;
  if (sepAU <= m.mergeAU) return 0;
  if (m.inspiralPerMy <= 0) return Infinity;
  return (Math.log(sepAU / m.mergeAU) / m.inspiralPerMy) * 1e6;
}

/**
 * Centro de un sistema de `radius` casillas metido en un lado del mapa de `size`: que ninguna
 * órbita se salga. Si el sistema es más grande que el mapa, queda en medio.
 */
export function fitCenter(center: number, radius: number, size: number): number {
  if (radius * 2 >= size) return size / 2;
  return Math.min(size - radius, Math.max(radius, center));
}

/** ¿Cabe en el mapa una órbita de `radius` casillas alrededor de (cx, cy)? */
export function orbitFits(
  cx: number,
  cy: number,
  radius: number,
  cols: number,
  rows: number,
): boolean {
  return cx - radius >= 0 && cx + radius <= cols && cy - radius >= 0 && cy + radius <= rows;
}

/** Nombre del sistema según cuántas estrellas tiene. */
export function systemLabel(stars: number): string {
  const names = ['', 'Estrella sola', 'Estrella doble', 'Sistema triple', 'Sistema cuádruple'];
  return names[stars] ?? `Sistema de ${stars} estrellas`;
}

/**
 * Hasta dónde (casillas) puede Órbita ligar dos estrellas: bindCells por el alcance de la gravedad
 * del más pesado (`heavierMass`), para poner estrellas a girar alrededor de un agujero negro enorme.
 */
export function bindReach(heavierMass: number, rules: Rules): number {
  return rules.multiples.bindCells * reachScale(heavierMass, rules);
}
