// Cometa: lanza un cometa de hielo a un planeta; al chocar (sim/bolides.ts) sube su agua.
import { launchBolide } from '../../sim/bolides';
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
    launchBolide(env.world, planet, 'comet');
    env.notify('¡Cometa en camino! Traerá agua');
  },
};
