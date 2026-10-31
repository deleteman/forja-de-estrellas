// Bendecir y Maldecir: la civilización del planeta sube o baja una etapa.
import { blessPlanet, cursePlanet } from '../../sim/lifePowers';
import { entersSystem } from './planetOnly';
import type { Power } from './types';

export const bless: Power = {
  id: 'bless',
  label: 'Bendecir',
  short: 'Bendice',
  icon: 'up',
  category: 'life',
  requires: 'power:bless',
  ...entersSystem,
  tapPlanet(env, planet) {
    const r = blessPlanet(env.world, env.rules, planet);
    if (r === 'no_civ') env.notify('Aquí no hay ninguna civilización');
    else if (r === 'cannot') env.notify('Le faltan elementos para avanzar');
  },
};

// Maldecir lo da el rango Jardinero, que llega en la fase 5: de momento está libre.
export const curse: Power = {
  id: 'curse',
  label: 'Maldecir',
  short: 'Maldice',
  icon: 'down',
  category: 'life',
  ...entersSystem,
  tapPlanet(env, planet) {
    const r = cursePlanet(env.world, env.rules, planet);
    if (r === 'no_civ') env.notify('Aquí no hay ninguna civilización');
    else if (r === 'cannot') env.notify('No puede bajar más');
  },
};
