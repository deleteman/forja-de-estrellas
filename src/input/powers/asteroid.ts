// Asteroide de regalo: lanza a un planeta un asteroide con el elemento elegido (ya forjado). El
// elemento llega al chocar (sim/bolides.ts).
import { elementByZ } from '../../rules/elements';
import { launchBolide } from '../../sim/bolides';
import { entersSystem } from './planetOnly';
import type { Power } from './types';

export const asteroid: Power = {
  id: 'asteroid',
  label: 'Asteroide',
  short: 'Regalo',
  icon: 'rock',
  category: 'life',
  requires: 'power:asteroid',
  needsElement: true,
  ...entersSystem,
  onReselect(env) {
    env.openElementPicker();
  },
  tapPlanet(env, planet) {
    const z = env.seedZ();
    if (z === null) {
      env.notify('Elige primero qué elemento regalar');
      env.openElementPicker();
      return;
    }
    if (launchBolide(env.world, planet, 'asteroid', z)) {
      env.notify(`Asteroide de ${elementByZ(z)?.name.toLowerCase() ?? z} en camino`);
    }
  },
};
