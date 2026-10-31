// Al agujero: tira un planeta al agujero negro más cercano.
import { throwIntoBlackHole } from '../../sim/planets';
import { entersSystem } from './planetOnly';
import type { Power } from './types';

export const swallow: Power = {
  id: 'swallow',
  label: 'Al agujero',
  icon: 'hole',
  category: 'destroy',
  ...entersSystem,
  tapPlanet(env, planet) {
    if (!throwIntoBlackHole(env.world, planet)) env.notify('No hay ningún agujero negro');
  },
};
