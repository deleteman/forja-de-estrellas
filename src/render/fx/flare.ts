// Fogonazo de una enana roja, visto desde el mapa: un chispazo naranja pequeño (el aviso y la onda
// grande se ven en la vista de sistema, flareLayer.ts).
import type { EffectModule } from './types';

export const flare: EffectModule = {
  events: ['flare'],
  start(fx, at) {
    fx.ring({
      x: at.x,
      y: at.y,
      radius: 2,
      colors: ['#ffd65a', '#ff8a3a'],
      duration: 0.8,
      thick: 1,
    });
    fx.burst(at.x, at.y, 10, 'flare', 0.05);
  },
};
