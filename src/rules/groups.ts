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

export const CNO_GROUP = GROUPS.indexOf('cno');
export const NE_FE_GROUP = GROUPS.indexOf('ne_fe');

/**
 * Tras los 8 grupos, las composiciones llevan tres «marcas». No son masa aparte (ya está dentro
 * de los grupos); solo dicen algo más de ese gas:
 * - LINEAGE: cuánto lo expulsó una estrella de segunda generación o posterior (generación).
 * - CARBON: cuánto del grupo CNO es carbono (el resto se cuenta como oxígeno y nitrógeno).
 * - IRON: cuánto del grupo neón–hierro es hierro (el resto es roca: silicio, magnesio...).
 * Con las dos últimas salen los planetas de carbono y de hierro (sección 6 del GDD).
 */
export const LINEAGE = GROUP_COUNT;
export const CARBON = GROUP_COUNT + 1;
export const IRON = GROUP_COUNT + 2;
export const COMPOSITION_LENGTH = GROUP_COUNT + 3;

/** Elementos que, sembrados a mano, cuentan para la marca de carbono o la de hierro. */
export const CARBON_ELEMENTS: readonly number[] = [6];
export const IRON_ELEMENTS: readonly number[] = [24, 25, 26];

/** ¿Es esta capa una marca (no masa)? */
export function isMarker(g: number): boolean {
  return g >= GROUP_COUNT;
}
