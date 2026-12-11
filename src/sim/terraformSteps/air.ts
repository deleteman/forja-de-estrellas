// Paso 3, aire: microbios, algas y fábricas de atmósfera. Sube la barra de gases hasta que el
// cielo de la superficie se vuelve azul (`hasAir`, lo mismo que mira el dibujo).
import { airBars, airShort, TERRAFORM } from '../../rules/terraform';
import { reclassify } from '../planets';
import type { TerraformStep } from './types';

export const airStep: TerraformStep = {
  id: 'air',
  label: 'Aire',
  units: (c) => (airShort(c.planet.bars.gases) ? 1 : 0),
  unitMy: () => TERRAFORM.steps.air.unitMy,
  apply: (c) => {
    c.planet.bars = airBars(c.planet.bars);
    reclassify(c.world, c.rules, c.planet, c.host, 'terraform');
  },
};
