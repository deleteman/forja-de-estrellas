// Luna volcánica: rocosa con marea alta, amarilla y naranja como Ío (no es helada).
import type { PlanetTypeRule } from './types';
import { isIcyMoon } from './icyMoon';

export const volcanicMoon: PlanetTypeRule = {
  id: 'volcanic_moon',
  cls: 'rocky',
  moon: true,
  test: (f, tempK, rules) => f.moon?.tide === 'high' && !isIcyMoon(f, tempK, rules),
};
