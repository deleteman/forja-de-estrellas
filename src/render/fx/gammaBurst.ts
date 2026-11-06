// Estallido de rayos gamma: una línea violeta que se apaga y un destello violeta.
import type { EffectModule } from './types';

export const gammaBurst: EffectModule = {
  events: ['grb_fired'],
  start(fx, at, e) {
    fx.beam(at.x, at.y, Number(e.dx) || 0, Number(e.dy) || 0, Number(e.length) || 0);
    fx.flash('#d0a0ff', 0.2, 0.4);
  },
};
