// Gigante roja: se hincha y enrojece a medida que avanza la fase.
import { lifetimeMy } from '../../../rules/stars';
import { redGiantProgress } from '../../../sim/bodies';
import { mixHex, phaseColor } from '../../starColors';
import type { BodyLook } from './types';

export const redGiant: BodyLook = (p, d) => {
  const progress = redGiantProgress(d.body, lifetimeMy(d.body.mass, d.rules) * 1e6, d.rules);
  const color = mixHex(d.base, phaseColor('red_giant', '#ff5a3a'), Math.min(1, progress * 2));
  p.star({ color, radiusPx: d.rpx, light: 0.9, haloScale: 0.8 }, d.sx, d.sy);
};
