// Plaga: la civilización del planeta pierde la mitad de sus sistemas. Nunca la borra del todo
// (le deja al menos la mitad), así que no pregunta.
import { findCiv } from '../../sim/civ';
import { plaguePlanet } from '../../sim/lifePowers';
import { entersSystem } from './planetOnly';
import type { Power } from './types';

export const plague: Power = {
  id: 'plague',
  label: 'Plaga',
  icon: 'skull',
  category: 'life',
  requires: 'power:plague',
  ...entersSystem,
  tapPlanet(env, planet) {
    if (!findCiv(env.world, planet.life?.civId)) {
      env.notify('Aquí no hay ninguna civilización');
      return;
    }
    const lost = plaguePlanet(env.world, env.rules, planet);
    env.notify(
      lost ? `Pierde ${lost} ${lost === 1 ? 'sistema' : 'sistemas'}` : 'Retrocede una etapa',
    );
  },
};
