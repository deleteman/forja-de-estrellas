// Paso 1, temperatura: espejos orbitales o sombrillas. Cada unidad es un escalón de Calentar o
// Enfriar (heatPlanet, igual que el poder del dios) hasta la zona templada.
import { heatStepsFor, TERRAFORM } from '../../rules/terraform';
import { heatPlanet, planetClimate } from '../planets';
import type { StepContext, TerraformStep } from './types';

function stepsLeft(c: StepContext): number {
  return heatStepsFor(planetClimate(c.planet, c.host, c.rules).tempK, c.rules);
}

export const temperatureStep: TerraformStep = {
  id: 'temperature',
  label: 'Temperatura',
  units: (c) => Math.abs(stepsLeft(c)),
  unitMy: () => TERRAFORM.steps.temperature.unitMy,
  apply: (c) => {
    const n = stepsLeft(c);
    if (n !== 0) heatPlanet(c.world, c.rules, c.planet, n > 0 ? 1 : -1);
  },
};
