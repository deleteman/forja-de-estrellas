// Mundo de lava: un rocoso demasiado cerca de su estrella.
import type { PlanetTypeRule } from './types';

export const lavaPlanet: PlanetTypeRule = {
  id: 'lava',
  cls: 'rocky',
  test: (_f, tempK, rules) => tempK >= rules.planets.lavaK,
};
