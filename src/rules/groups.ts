// Los 8 grupos de elementos que sigue la simulación (sección 4 del GDD).

export const GROUPS = [
  'hydrogen',
  'helium',
  'light',
  'cno',
  'ne_fe',
  'co_sn',
  'heavy',
  'synthetic',
] as const;
export const GROUP_COUNT = GROUPS.length;

/**
 * Las composiciones llevan una posición más tras los 8 grupos: el «linaje», cuánto de ese gas
 * lo expulsó una estrella de segunda generación o posterior. No cuenta como masa aparte (ya está
 * dentro de los grupos); solo sirve para saber de qué generación es una estrella nueva.
 */
export const LINEAGE = GROUP_COUNT;
export const COMPOSITION_LENGTH = GROUP_COUNT + 1;
