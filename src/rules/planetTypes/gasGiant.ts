// Gigante gaseoso: el gigante que no es helado.
import type { PlanetTypeRule } from './types';

export const gasGiant: PlanetTypeRule = {
  id: 'gas_giant',
  cls: 'giant',
  test: () => true,
};
