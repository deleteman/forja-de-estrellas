// Pandemia (la Plaga del mapa; la de la superficie es otro pincel): la civilización del planeta
// salta de enfermos de sistema en sistema y pierde la mitad de ellos. Nunca la borra del todo
// (le deja al menos la mitad), así que no pregunta.
import { findCiv } from '../../sim/civ';
import { plaguePlanet } from '../../sim/lifePowers';
import { entersSystem } from './planetOnly';
import type { Power } from './types';

export const plague: Power = {
  id: 'plague',
  label: 'Pandemia',
  short: 'Pandem',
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
