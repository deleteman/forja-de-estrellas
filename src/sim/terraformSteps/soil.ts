// Paso 4, suelo: asteroides con los CHNOPS que falten (giftAsteroid, como el poder Asteroide),
// solo si ese elemento existe en algún cuerpo de su sistema. Si no, la obra se queda atascada y la
// ficha dice qué falta.
import { missingChnops, soilUnitMy } from '../../rules/terraform';
import { giftAsteroid } from '../planets';
import type { StepContext, TerraformStep } from './types';

/** ¿Hay `z` en otro planeta, luna o cinturón de la misma estrella (y ya existe en el universo)? */
function inSystem(c: StepContext, z: number): boolean {
  const { world, planet, host } = c;
  if (!world.discovered[z]) return false;
  const has = (b: { id?: number; hostId: number; elements: number[] }) =>
    b.hostId === host.id && b.id !== planet.id && b.elements.includes(z);
  return (
    world.planets.some(has) ||
    world.moons.some(has) ||
    world.belts.some((b) => b.hostId === host.id && b.elements.includes(z))
  );
}

function bringable(c: StepContext): number[] {
  return missingChnops(c.planet.elements, c.rules).filter((z) => inSystem(c, z));
}

export const soilStep: TerraformStep = {
  id: 'soil',
  label: 'Suelo',
  units: (c) => missingChnops(c.planet.elements, c.rules).length,
  unitMy: (c) => soilUnitMy(missingChnops(c.planet.elements, c.rules).length),
  apply: (c) => {
    const z = bringable(c)[0];
    if (z !== undefined) giftAsteroid(c.world, c.rules, c.planet, z);
  },
  stuck: (c) => {
    const missing = missingChnops(c.planet.elements, c.rules);
    if (missing.length === 0 || bringable(c).length > 0) return null;
    return missing[0]!;
  },
};
