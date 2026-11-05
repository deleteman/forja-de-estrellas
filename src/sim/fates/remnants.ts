// Lo que hacen los cadáveres: la enana blanca explota si pasa del límite de Chandrasekhar y, si
// ha juntado bastante hidrógeno tragado, lo quema de golpe en una nova; la estrella de neutrones
// colapsa si engorda demasiado y el agujero negro traga gas.
import type { Rules } from '../../rules/config';
import { forEachInCircle, takeFraction } from '../gas';
import { currentRadius, displayName, type Body } from '../bodies';
import { depositEjecta } from '../ejecta';
import { emit, type World } from '../state';
import { enterPhase, explodeIa } from '../star';
import type { Fate } from './types';

/**
 * Nova de una enana blanca sola: quema el hidrógeno juntado, se queda keepShare y lanza el resto
 * como gas lejos, a ejectFromCells celdas o más (la masa no se pierde). La catástrofe `nova` alcanza a sus planetas.
 */
export function novaBurst(world: World, rules: Rules, star: Body): void {
  const n = rules.remnants.nova;
  const fuel = star.novaFuel ?? 0;
  const lost = Math.min(fuel * (1 - n.keepShare), star.mass);
  star.novaFuel = 0;
  star.novas = (star.novas ?? 0) + 1;
  star.mass -= lost;
  depositEjecta(world, rules, {
    factory: 'nova',
    x: star.x,
    y: star.y,
    mass: lost,
    composition: star.composition,
    generation: star.generation,
    names: [displayName(star)],
    // Sale disparado: cae fuera del alcance de su gravedad y no vuelve a ella.
    fromCells: n.ejectFromCells,
  });
  emit(world, {
    type: 'nova',
    id: star.id,
    count: star.novas,
    alone: true,
    radiusAU: n.radiusAU,
    name: displayName(star),
    x: star.x,
    y: star.y,
  });
}

export const whiteDwarfFate: Fate = {
  update(star, { world, rules }) {
    if (star.mass > rules.stars.chandrasekhar) {
      explodeIa(world, rules, star, 'accretion');
      return;
    }
    if ((star.novaFuel ?? 0) >= rules.remnants.nova.fuel) novaBurst(world, rules, star);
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
