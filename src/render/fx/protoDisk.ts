// Disco de polvo alrededor de una estrella recién encendida, que gira y se aprieta hasta hacerse
// planetas.
import type { EffectModule } from './types';

export const protoDisk: EffectModule = {
  events: ['disk_formed'],
  start(fx, at, _e, rules) {
    fx.disk(at.x, at.y, rules.planets.diskSeconds);
  },
};
