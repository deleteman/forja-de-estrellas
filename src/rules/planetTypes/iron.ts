// Planeta de hierro: mucho hierro y poca roca (gas de una supernova Ia).
import type { PlanetTypeRule } from './types';

export const ironPlanet: PlanetTypeRule = {
  id: 'iron',
  cls: 'rocky',
  test: (f, _t, rules) => f.bars.iron > 0 && f.bars.iron >= rules.planets.ironRatio * f.bars.rock,
};
