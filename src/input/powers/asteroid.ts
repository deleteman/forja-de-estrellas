// Asteroide de regalo: lanza a un planeta un asteroide con el elemento elegido (ya forjado).
import { elementByZ } from '../../rules/elements';
import { giftAsteroid } from '../../sim/planets';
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
    if (giftAsteroid(env.world, env.rules, planet, z)) {
      env.notify(`Regalo: ${elementByZ(z)?.name ?? z}`);
    }
  },
};
