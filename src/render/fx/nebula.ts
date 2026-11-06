// Nebulosa planetaria: dos anillos de colores que se abren despacio, más grandes que el gas que
// deja, para que se vea la «flor».
import { ejectaRadius, factory } from '../../rules/nucleosynthesis';
import type { Rules } from '../../rules/config';
import { NEBULA_PALETTE } from '../starColors';
import type { EffectModule } from './types';

/** Radio mínimo (celdas) con que se dibuja una nebulosa planetaria. */
const NEBULA_MIN_CELLS = 8;

/** Radio (celdas) con que se dibuja la nebulosa de una estrella de `mass` soles. */
export function nebulaRadius(mass: number, rules: Rules): number {
  return Math.max(NEBULA_MIN_CELLS, ejectaRadius(factory(rules, 'planetary_nebula'), mass) * 3);
}

export const nebula: EffectModule = {
  events: ['nebula'],
  start(fx, at, _e, rules) {
    const radius = nebulaRadius(at.mass, rules);
    for (const [scale, thick] of [
      [1, 4],
      [0.6, 3],
    ] as const) {
      fx.ring({
        x: at.x,
        y: at.y,
        radius: radius * scale,
        colors: NEBULA_PALETTE,
        duration: rules.stars.phases.nebulaSeconds,
        thick,
      });
    }
  },
};
