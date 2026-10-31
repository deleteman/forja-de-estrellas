// Tipo Sol y estrella blanca: secuencia principal → gigante roja → nebulosa planetaria →
// enana blanca.
import { die, enterPhase, lifetimeYears } from '../star';
import type { Fate } from './types';

export const lowMassFate: Fate = {
  update(star, ctx) {
    const { rules, world } = ctx;
    const life = lifetimeYears(star, rules);
    switch (star.phase) {
      case 'main_sequence':
        if (star.age >= life * rules.stars.phases.mainSequence)
          enterPhase(world, star, 'red_giant');
        break;
      case 'red_giant':
        if (star.age >= life) die(ctx, star, 'planetary_nebula', 'nebula', 'nebula');
        break;
      case 'iron_flash':
        // Si adelgazó (le robaron gas) ya no es masiva: vuelve a la secuencia principal.
        star.phase = 'main_sequence';
        break;
    }
  },
};

/** La nebulosa se expande unos segundos reales y en el centro queda la enana blanca. */
export const nebulaFate: Fate = {
  update(star, { world, rules }) {
    if (star.phaseSeconds >= rules.stars.phases.nebulaSeconds) {
      enterPhase(world, star, 'white_dwarf');
    }
  },
};
