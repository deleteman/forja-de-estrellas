// Gigante azul e hipergigante: secuencia principal → parpadeo de hierro → supernova →
// estrella de neutrones o agujero negro. Por encima de directCollapse, colapso directo.
import { deathKindForMass, remnantForMass } from '../../rules/stars';
import { isAliveStar, type Body } from '../bodies';
import { die, enterPhase, lifetimeYears } from '../star';
import type { Fate, FateContext } from './types';

export const massiveFate: Fate = {
  update(star, ctx) {
    const { rules, world } = ctx;
    switch (star.phase) {
      case 'main_sequence':
        if (star.age < lifetimeYears(star, rules)) break;
        if (deathKindForMass(star.mass, rules) === 'direct_collapse') {
          die(ctx, star, 'direct_collapse', 'black_hole', 'direct_collapse');
        } else {
          enterPhase(world, star, 'iron_flash');
        }
        break;
      case 'iron_flash':
        if (star.phaseSeconds >= rules.stars.phases.ironFlashSeconds) {
          const remnant =
            remnantForMass(star.mass, rules) === 'black_hole' ? 'black_hole' : 'neutron_star';
          die(ctx, star, 'supernova', remnant, 'supernova');
        }
        break;
      case 'red_giant':
        // Una estrella mediana que engordó hasta ser masiva sigue su vida como masiva.
        star.phase = 'main_sequence';
        break;
    }
  },
};

/** Provocar supernova: una estrella masiva viva explota ya, sin esperar. */
export function forceSupernova(star: Body, ctx: FateContext): boolean {
  if (!isAliveStar(star)) return false;
  const remnant = remnantForMass(star.mass, ctx.rules);
  if (remnant !== 'neutron_star' && remnant !== 'black_hole') return false;
  die(ctx, star, 'supernova', remnant, 'supernova');
  return true;
}
