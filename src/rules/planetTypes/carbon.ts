// Planeta de carbono: más carbono que oxígeno en el gas; la roca es diamante.
import type { PlanetTypeRule } from './types';

export const carbonPlanet: PlanetTypeRule = {
  id: 'carbon',
  cls: 'rocky',
  test: (f) => f.bars.carbon > 0 && f.bars.carbon > f.bars.water,
};
