// Bola de nieve: un rocoso demasiado lejos (o junto a una estrella que ya no brilla).
import type { PlanetTypeRule } from './types';

export const snowballPlanet: PlanetTypeRule = {
  id: 'snowball',
  cls: 'rocky',
  test: (_f, tempK, rules) => tempK <= rules.planets.snowK,
};
