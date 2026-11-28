// Al agujero: tira un planeta (o un cinturón de asteroides) al agujero negro más cercano.
import { throwBeltIntoBlackHole } from '../../sim/beltPowers';
import { throwIntoBlackHole } from '../../sim/planets';
import { mayErase } from './confirm';
import { entersSystem } from './planetOnly';
import type { Power } from './types';

export const swallow: Power = {
  id: 'swallow',
  label: 'Al agujero',
  short: 'Tirar',
  icon: 'hole',
  category: 'destroy',
  ...entersSystem,
  tapPlanet(env, planet) {
    if (!mayErase(env, [planet])) return;
    if (!throwIntoBlackHole(env.world, planet)) env.notify('No hay ningún agujero negro');
  },
  tapBelt(env, belt) {
    if (!throwBeltIntoBlackHole(env.world, belt)) env.notify('No hay ningún agujero negro');
  },
};
