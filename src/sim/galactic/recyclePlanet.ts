// Reciclar un planeta: en un sistema suyo sin ningún planeta libre que colonizar, deshace en polvo
// uno sin vida (nunca uno con vida, ni propia ni de nadie) que no puede colonizar (un gigante, por
// ejemplo) y con ese polvo se forma otro como en el disco de siempre (`destroyPlanet` con causa
// `recycled` y `formPlanets`). Evento `galactic_recycle`.
import { displayName } from '../bodies';
import { colonizable } from '../expansion';
import { destroyPlanet, formPlanets, planetName, planetsOf } from '../planets';
import { emit, findBody } from '../state';
import type { GalacticAbility } from './types';

export const recyclePlanet: GalacticAbility = {
  ability: 'recyclePlanet',
  act(world, rules, civ) {
    const usable = rules.life.expansion.colonyTypes;
    for (const id of civ.systems) {
      const star = findBody(world, id);
      if (!star) continue;
      const planets = planetsOf(world, star.id);
      if (planets.some((p) => colonizable(world, p, rules))) continue;
      const old = planets.find((p) => p.life === null && !usable.includes(p.type));
      if (!old) continue;
      const oldName = planetName(old);
      destroyPlanet(world, old, 'recycled', star.x, star.y);
      const [planet] = formPlanets(world, rules, star, 1);
      emit(world, {
        type: 'galactic_recycle',
        civId: civ.id,
        name: civ.name,
        oldId: old.id,
        old: oldName,
        planetId: planet?.id ?? null,
        planet: planet ? planetName(planet) : null,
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
