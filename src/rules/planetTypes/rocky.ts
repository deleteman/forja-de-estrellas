// Rocoso: lo que queda cuando ningún otro tipo rocoso encaja.
import type { PlanetTypeRule } from './types';

export const rockyPlanet: PlanetTypeRule = {
  id: 'rocky',
  cls: 'rocky',
  test: () => true,
};
