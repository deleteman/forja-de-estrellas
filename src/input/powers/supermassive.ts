// Supermasivo: toca el mapa y aparece un agujero negro supermasivo, el centro de una galaxia
// (sim/galaxy.ts). Se compra en la tienda o lo regala el logro «Ondas».
import { placeSupermassive } from '../../sim/godPowers';
import type { Power } from './types';

export const supermassive: Power = {
  id: 'supermassive',
  label: 'Supermasivo',
  icon: 'galaxy',
  category: 'destroy',
  requires: 'power:supermassive',
  tapEmpty(env, x, y) {
    placeSupermassive(env.world, env.rules, x, y);
  },
};
