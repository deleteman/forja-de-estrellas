// Calentar y Enfriar: suben o bajan la temperatura de un planeta un escalón.
import { heatPlanet } from '../../sim/planets';
import { entersSystem } from './planetOnly';
import type { Power } from './types';

// Llegan con el rango Arquitecto (fase 6); hasta entonces son gratis.
export const heat: Power = {
  id: 'heat',
  label: 'Calentar',
  icon: 'sun',
  category: 'energy',
  ...entersSystem,
  tapPlanet(env, planet) {
    heatPlanet(env.world, env.rules, planet, 1);
  },
};

export const cool: Power = {
  id: 'cool',
  label: 'Enfriar',
  icon: 'snow',
  category: 'energy',
  ...entersSystem,
  tapPlanet(env, planet) {
    heatPlanet(env.world, env.rules, planet, -1);
  },
};
