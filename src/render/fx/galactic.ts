// Lo que hace una civilización galáctica (sim/galactic/) se ve: un anillo dorado que se abre donde
// actúa (la estrella que aparta, la que enciende, el sistema donde forma o recicla un planeta).
import type { EffectModule } from './types';

export const galactic: EffectModule = {
  events: ['galactic_shield', 'galactic_ignite', 'galactic_planet', 'galactic_recycle'],
  start(fx, at) {
    fx.ring({ x: at.x, y: at.y, radius: 5, colors: ['#ffe27a', '#7af0ff'], duration: 1.2, thick: 1 });
  },
};
