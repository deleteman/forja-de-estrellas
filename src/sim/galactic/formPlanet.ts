// Formar un planeta con el polvo de un sistema suyo: si a `galactic.formPlanet.radiusCells` de su
// estrella hay `formPlanet.minSolar` soles de gas o más y le caben más planetas
// (`planets.maxCount`), se condensa uno como en el disco de siempre (`formPlanets`, con su
// `planet_born`) y ese gas se gasta. Evento `galactic_planet`.
import type { Rules } from '../../rules/config';
import { displayName, isAliveStar, type Body } from '../bodies';
import { densityAt, emptyComposition, forEachInCircle, takeFraction } from '../gas';
import { formPlanets, planetName, planetsOf } from '../planets';
import { emit, findBody, type World } from '../state';
import type { GalacticAbility } from './types';

/** Soles de gas a `radiusCells` de la estrella (el polvo de su sistema). */
export function dustAround(world: World, rules: Rules, star: Body): number {
  let sum = 0;
  forEachInCircle(world.gas, star.x, star.y, rules.life.galactic.formPlanet.radiusCells, (i) => {
    sum += densityAt(world.gas, i);
  });
  return sum * rules.gas.gasToSolar;
}

/** Gasta `solar` soles del gas alrededor de la estrella (lo mismo de cada celda, en proporción). */
function spendDust(world: World, rules: Rules, star: Body, solar: number, total: number): void {
  const fraction = Math.min(1, solar / total);
  const sink = emptyComposition();
  forEachInCircle(world.gas, star.x, star.y, rules.life.galactic.formPlanet.radiusCells, (i) => {
    takeFraction(world.gas, i, fraction, sink);
  });
}

export const formPlanet: GalacticAbility = {
  ability: 'formPlanet',
  act(world, rules, civ) {
    const { minSolar } = rules.life.galactic.formPlanet;
    for (const id of civ.systems) {
      const star = findBody(world, id);
      if (!star || !isAliveStar(star)) continue;
      if (planetsOf(world, star.id).length >= rules.planets.maxCount) continue;
      const dust = dustAround(world, rules, star);
      if (dust < minSolar) continue;
      const [planet] = formPlanets(world, rules, star, 1);
      if (!planet) continue;
      spendDust(world, rules, star, minSolar, dust);
      emit(world, {
        type: 'galactic_planet',
        civId: civ.id,
        name: civ.name,
        planetId: planet.id,
        planet: planetName(planet),
        starId: star.id,
        star: displayName(star),
        x: star.x,
        y: star.y,
      });
      return true;
    }
    return false;
  },
};
