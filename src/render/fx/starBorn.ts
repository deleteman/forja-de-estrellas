// Una estrella se enciende: un anillo blanco pequeño y rápido.
import type { EffectModule } from './types';

export const starBorn: EffectModule = {
  events: ['star_born'],
  start(fx, at) {
    fx.ring({ x: at.x, y: at.y, radius: 2.5, colors: ['#ffffff'], duration: 0.4, thick: 1 });
  },
};
