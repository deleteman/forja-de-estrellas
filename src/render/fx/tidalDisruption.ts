// Una estrella desgarrada junto a un agujero negro: chorro de partículas calientes.
import type { EffectModule } from './types';

export const tidalDisruption: EffectModule = {
  events: ['tidal_disruption'],
  start(fx, at) {
    fx.burst(at.x, at.y, 30, 'tidal_disruption', 0.08);
  },
};
