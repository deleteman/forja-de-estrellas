// Una parte de un imperio se independiza (sim/secession.ts): un anillo que se abre en el sistema
// rebelde, en rojo y blanco, como una grieta que se aleja de la capital.
import type { EffectModule } from './types';

export const secession: EffectModule = {
  events: ['civ_seceded'],
  start(fx, at) {
    fx.ring({
      x: at.x,
      y: at.y,
      radius: 8,
      colors: ['#ff7a7a', '#ffffff'],
      duration: 1.6,
      thick: 2,
    });
  },
};
