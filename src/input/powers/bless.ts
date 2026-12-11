// Bendecir y Maldecir: la civilización del planeta sube o baja una etapa. Sobre una civilización que
// terraforma, Bendecir además acorta a la mitad el paso en curso y Maldecir cancela la obra
// (sim/terraformGod/).
import { blessPlanet, cursePlanet } from '../../sim/lifePowers';
import { helpTerraform } from '../../sim/terraformGod/registry';
import { entersSystem } from './planetOnly';
import type { Power } from './types';

export const bless: Power = {
  id: 'bless',
  label: 'Bendecir',
  short: 'Bendice',
  icon: 'up',
  category: 'life',
  requires: 'power:bless',
  ...entersSystem,
  tapPlanet(env, planet) {
    const helped = helpTerraform(env.world, env.rules, planet, 'bless').length > 0;
    const r = blessPlanet(env.world, env.rules, planet);
    // Si ayudó a una obra, el aviso es el de la obra.
    if (helped) return;
    if (r === 'no_civ') env.notify('Aquí no hay ninguna civilización');
    else if (r === 'cannot') env.notify('Le faltan elementos para avanzar');
  },
};

// Maldecir lo da el rango Jardinero, que llega en la fase 6: de momento está libre.
export const curse: Power = {
  id: 'curse',
  label: 'Maldecir',
  short: 'Maldice',
  icon: 'down',
  category: 'life',
  ...entersSystem,
  tapPlanet(env, planet) {
    const cancelled = helpTerraform(env.world, env.rules, planet, 'curse').length > 0;
    const r = cursePlanet(env.world, env.rules, planet);
    if (cancelled) return;
    if (r === 'no_civ') env.notify('Aquí no hay ninguna civilización');
    else if (r === 'cannot') env.notify('No puede bajar más');
  },
};
