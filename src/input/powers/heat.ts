// Calentar y Enfriar: suben o bajan la temperatura de un planeta un escalón (`heatStepK`) y su
// clima un grado (fase 9), al instante: el clima se vuelve a mirar en el momento, así que el
// umbral que se cruce (casquetes, mar, población) llega con el toque.
import { CLIMATE } from '../../rules/climate';
import { evaluateClimate } from '../../sim/climate';
import { heatPlanet, type Planet } from '../../sim/planets';
import type { PowerEnv } from './types';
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
    warm(env, planet, 1);
  },
};

export const cool: Power = {
  id: 'cool',
  label: 'Enfriar',
  icon: 'snow',
  category: 'energy',
  ...entersSystem,
  tapPlanet(env, planet) {
    warm(env, planet, -1);
  },
};

function warm(env: PowerEnv, planet: Planet, dir: 1 | -1): void {
  heatPlanet(env.world, env.rules, planet, dir);
  evaluateClimate(env.world, env.rules, planet, 0, CLIMATE, 'god');
}
