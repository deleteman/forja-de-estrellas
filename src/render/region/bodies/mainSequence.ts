// Estrella normal (y enana marrón): disco de su color con halo; más tenue cuanto menos brilla.
import { brightness } from '../../../sim/bodies';
import type { BodyLook } from './types';

export const mainSequence: BodyLook = (p, d) => {
  const light = 0.25 + 0.75 * brightness(d.body, d.rules);
  p.star({ color: d.base, radiusPx: d.rpx, light, haloScale: 1.2 }, d.sx, d.sy);
};
