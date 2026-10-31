// Fichas de data/elements.json, tipadas, y a qué grupo de la simulación pertenece cada uno.
import elementsJson from '../../data/elements.json';

export interface ElementInfo {
  z: number;
  symbol: string;
  name: string;
  family: string;
  source: string;
  fact: string;
  where: string;
  uses: string;
  sprite: string;
}

export const ELEMENTS: readonly ElementInfo[] = elementsJson;

export function elementByZ(z: number): ElementInfo | undefined {
  return ELEMENTS[z - 1]?.z === z ? ELEMENTS[z - 1] : ELEMENTS.find((e) => e.z === z);
}

/**
 * Grupo de la simulación (índice en GROUPS) de un elemento: hidrógeno, helio, ligeros (3–5),
 * CNO (6–9), neón a hierro (10–26), cobalto a estaño (27–50), pesados (51–92), sintéticos.
 */
export function groupForZ(z: number): number {
  if (z <= 1) return 0;
  if (z === 2) return 1;
  if (z <= 5) return 2;
  if (z <= 9) return 3;
  if (z <= 26) return 4;
  if (z <= 50) return 5;
  if (z <= 92) return 6;
  return 7;
}
