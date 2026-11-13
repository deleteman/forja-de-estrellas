// El paso de las estrellas: envejece cada cuerpo y le aplica su destino (tabla de sim/fates/).
// Va aparte de star.ts para que no haya ciclo: los destinos importan star.ts, y si star.ts
// importara su tabla, cargar primero un destino (p. ej. el poder Supernova) la dejaría a medias.
import type { Rules } from '../rules/config';
import { isLiving } from './bodies';
import { FATES, REMNANT_FATES } from './fates/registry';
import type { FateContext } from './fates/types';
import type { World } from './state';

/** Avanza la edad de todos los cuerpos y aplica su destino. */
export function updateStars(world: World, rules: Rules, years: number, seconds: number): void {
  const ctx: FateContext = { world, rules, years, seconds };
  for (const star of [...world.bodies]) {
    if (!world.bodies.includes(star)) continue;
    star.age += years;
    star.phaseYears += years;
    star.phaseSeconds += seconds;
    const fate = isLiving(star) ? FATES[star.type] : REMNANT_FATES[star.phase];
    fate?.update(star, ctx);
  }
}
