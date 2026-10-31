// Agujero negro: toca el mapa y aparece un agujero negro de 10 soles.
import { placeBlackHole } from '../../sim/godPowers';
import type { Power } from './types';

export const blackHole: Power = {
  id: 'black_hole',
  label: 'Agujero',
  icon: 'hole',
  category: 'destroy',
  requires: 'power:black_hole',
  tapEmpty(env, x, y) {
    placeBlackHole(env.world, env.rules, x, y);
  },
  tapBody(env, body) {
    placeBlackHole(env.world, env.rules, body.x, body.y);
  },
};
