// Estrella fugitiva que sale despedida de su sistema: un destello dorado pequeño.
import type { EffectModule } from './types';

export const runaway: EffectModule = {
  events: ['runaway_star'],
  start(fx, at) {
    fx.ring({ x: at.x, y: at.y, radius: 1.5, colors: ['#ffd65a'], duration: 0.5, thick: 1 });
  },
};
