// Luna grande: la que deja un choque medio de dos rocosos, gris y de un cuarto del planeta.
import type { PlanetTypeRule } from './types';

export const bigMoon: PlanetTypeRule = {
  id: 'big_moon',
  cls: 'rocky',
  moon: true,
  test: (f) => f.moon?.big === true,
};
