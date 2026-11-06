// Dos planetas que chocan, vistos desde el mapa: un chispazo junto a su estrella.
import type { EffectModule } from './types';

export const planetImpact: EffectModule = {
  events: ['planet_impact'],
  start(fx, at) {
    fx.ring({ x: at.x, y: at.y, radius: 2, colors: ['#ffd65a'], duration: 0.5, thick: 1 });
  },
};
