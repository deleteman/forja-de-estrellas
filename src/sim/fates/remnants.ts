// Lo que hacen los cadáveres: la enana blanca explota si pasa del límite de Chandrasekhar, la
// estrella de neutrones colapsa si engorda demasiado y el agujero negro traga gas.
import { forEachInCircle, takeFraction } from '../gas';
import { currentRadius } from '../bodies';
import { enterPhase, explodeIa } from '../star';
import type { Fate } from './types';

export const whiteDwarfFate: Fate = {
  update(star, { world, rules }) {
    if (star.mass > rules.stars.chandrasekhar) explodeIa(world, rules, star, 'accretion');
  },
};

export const neutronStarFate: Fate = {
  update(star, { world, rules }) {
    if (star.mass > rules.remnants.neutronToBlackHole) {
      enterPhase(world, star, 'black_hole', { cause: 'collapse' });
    }
  },
};

export const blackHoleFate: Fate = {
  update(star, { world, rules }) {
    const rate = rules.remnants.blackHoleAccretion;
    if (rate <= 0) return;
    let eaten = 0;
    const r = Math.max(1, currentRadius(star, rules));
    forEachInCircle(world.gas, star.x, star.y, r, (i) => {
      eaten += takeFraction(world.gas, i, rate, star.composition);
    });
    star.mass += eaten * rules.gas.gasToSolar;
  },
};
