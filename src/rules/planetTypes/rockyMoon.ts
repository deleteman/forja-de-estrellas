// Luna rocosa: gris con cráteres; lo que queda cuando ningún otro tipo de luna encaja.
import type { PlanetTypeRule } from './types';

export const rockyMoon: PlanetTypeRule = {
  id: 'rocky_moon',
  cls: 'rocky',
  moon: true,
  test: () => true,
};
