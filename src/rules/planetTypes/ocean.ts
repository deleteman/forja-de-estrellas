// Oceánico: rocoso en la zona templada con agua abundante. El mejor candidato para la vida.
import { isTemperate } from '../planets';
import type { PlanetTypeRule } from './types';

export const oceanPlanet: PlanetTypeRule = {
  id: 'ocean',
  cls: 'rocky',
  test: (f, tempK, rules) => isTemperate(tempK, rules) && f.bars.water >= rules.planets.oceanWater,
};
