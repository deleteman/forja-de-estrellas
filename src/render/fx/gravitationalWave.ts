// Fusión de dos agujeros negros: una onda gravitatoria ancha y la pantalla tiembla.
import type { EffectModule } from './types';

export const gravitationalWave: EffectModule = {
  events: ['black_hole_merge'],
  start(fx, at) {
    fx.shake(1.2, 3);
    fx.ring({ x: at.x, y: at.y, radius: 30, colors: ['#8090c0'], duration: 1.5, thick: 1 });
  },
};
