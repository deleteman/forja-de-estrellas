// Estrella borrada: se deshace en un anillo suave que se abre hasta donde deja su gas.
import type { EffectModule } from './types';

export const starErased: EffectModule = {
  events: ['star_erased'],
  start(fx, at, _e, rules) {
    fx.ring({
      x: at.x,
      y: at.y,
      radius: rules.powers.eraseRadius,
      colors: ['#c8d0f0', '#7aa0ff'],
      duration: 0.8,
      thick: 2,
    });
    fx.burst(at.x, at.y, 20, 'erased', 0.06);
  },
};
