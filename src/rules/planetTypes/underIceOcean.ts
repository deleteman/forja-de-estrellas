// Luna con océano bajo el hielo: helada, con la marea que le calienta un océano por dentro.
import type { PlanetTypeRule } from './types';
import { isIcyMoon } from './icyMoon';

export const underIceOcean: PlanetTypeRule = {
  id: 'under_ice_ocean',
  cls: 'rocky',
  moon: true,
  test: (f, tempK, rules) => f.moon?.ocean === true && isIcyMoon(f, tempK, rules),
};
