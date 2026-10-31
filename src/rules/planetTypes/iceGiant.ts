// Gigante helado: muy lejos de la estrella con la que nació, gas frío con agua y metano.
import { iceLineAU } from '../planets';
import type { PlanetTypeRule } from './types';

export const iceGiant: PlanetTypeRule = {
  id: 'ice_giant',
  cls: 'giant',
  test: (f, _t, rules) =>
    f.distanceAU >= rules.planets.iceGiantFactor * iceLineAU(f.baseLuminosity, rules),
};
