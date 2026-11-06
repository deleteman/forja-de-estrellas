// Dos estrellas quedan ligadas (o una más se suma al sistema): un anillo verde.
import type { EffectModule } from './types';

export const systemBond: EffectModule = {
  events: ['system_formed', 'system_grew'],
  start(fx, at) {
    fx.ring({ x: at.x, y: at.y, radius: 3.5, colors: ['#9affb0'], duration: 0.6, thick: 1 });
  },
};
