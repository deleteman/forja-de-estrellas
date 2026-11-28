// Aviso del choque de dos estrellas que cambia su destino: «Ahora acabará como agujero negro».
import type { Remnant } from '../../rules/stars';
import type { SimEvent } from '../../sim/events';

/** Cómo acabará la estrella nueva, por su resto (rules/stars.ts `remnantForMass`). */
export const FATE_TEXT: Readonly<Record<Remnant, string | null>> = {
  black_hole: 'acabará como agujero negro',
  neutron_star: 'acabará como estrella de neutrones',
  white_dwarf: 'acabará como enana blanca',
  fades: 'se apagará despacio, sin explotar',
  none: null,
};

/** El aviso de un `merge` de estrellas cuyo destino cambia; null para cualquier otro evento. */
export function mergeNotice(e: SimEvent): string | null {
  if (e.type !== 'merge' || e.kind !== 'stars' || e.fateChanged !== true) return null;
  const fate = FATE_TEXT[e.remnant as Remnant];
  return fate ? `¡Choque de estrellas! Ahora ${fate}` : null;
}
