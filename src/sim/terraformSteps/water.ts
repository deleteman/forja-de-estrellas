// Paso 2, agua: cometas del propio sistema (cometHit, como el poder Cometa). Cada luna helada
// colonizada del sistema acorta cada nivel (`icyMoonDiscount`).
import { waterLevels, waterUnitMy } from '../../rules/terraform';
import { icyMoonsOf } from '../moonColonies';
import { cometHit } from '../planets';
import type { TerraformStep } from './types';

export const waterStep: TerraformStep = {
  id: 'water',
  label: 'Agua',
  units: (c) => waterLevels(c.planet.bars.water, c.rules),
  unitMy: (c) => waterUnitMy(icyMoonsOf(c.world, c.civ, c.host.id)),
  apply: (c) => cometHit(c.world, c.rules, c.planet),
};
