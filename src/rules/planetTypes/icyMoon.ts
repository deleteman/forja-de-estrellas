// Luna helada: fría como una bola de nieve y con agua de sobra (data/moons.json `icyWater`).
import type { Rules } from '../config';
import { MOONS } from '../moons';
import type { PlanetFacts } from '../planets';
import type { PlanetTypeRule } from './types';

export function isIcyMoon(f: PlanetFacts, tempK: number, rules: Rules): boolean {
  return tempK <= rules.planets.snowK && f.bars.water >= MOONS.icyWater - 1e-9;
}

export const icyMoon: PlanetTypeRule = {
  id: 'icy_moon',
  cls: 'rocky',
  moon: true,
  test: isIcyMoon,
};
