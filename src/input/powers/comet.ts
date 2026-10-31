// Cometa: lanza un cometa de hielo a un planeta y sube su agua.
import { cometHit } from '../../sim/planets';
import { entersSystem } from './planetOnly';
import type { Power } from './types';

export const comet: Power = {
  id: 'comet',
  label: 'Cometa',
  icon: 'comet',
  category: 'move',
  requires: 'power:comet',
  ...entersSystem,
  tapPlanet(env, planet) {
    cometHit(env.world, env.rules, planet);
    env.notify('¡Cometa! Más agua');
  },
};
