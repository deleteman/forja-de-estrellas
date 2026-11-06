// Agujero negro evaporado (radiación de Hawking de golpe): destello blanco, onda y sacudida.
import type { EffectModule } from './types';

export const hawking: EffectModule = {
  events: ['black_hole_evaporated'],
  start(fx, at) {
    fx.flash('#ffffff', 0.35, 0.6);
    fx.shake(0.8, 3);
    fx.ring({ x: at.x, y: at.y, radius: 20, colors: ['#8090c0'], duration: 1.2, thick: 1 });
  },
};
