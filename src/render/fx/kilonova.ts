// Kilonova: el choque de dos estrellas de neutrones, dorado.
import type { EffectModule } from './types';

export const kilonova: EffectModule = {
  events: ['kilonova'],
  start(fx, at) {
    fx.explosion(at.x, at.y, 6, 'kilonova', '#ffd700');
  },
};
