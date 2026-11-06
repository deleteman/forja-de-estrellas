// Nova: la enana blanca quema de golpe el gas que le robó a su pareja.
import type { EffectModule } from './types';

export const nova: EffectModule = {
  events: ['nova'],
  start(fx, at) {
    fx.ring({
      x: at.x,
      y: at.y,
      radius: 2,
      colors: ['#ffffff', '#a0d0ff'],
      duration: 0.6,
      thick: 1,
    });
  },
};
