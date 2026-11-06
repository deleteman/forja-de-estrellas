// Estrella de neutrones: un punto con dos haces opuestos que giran, como un faro.
import { phaseColor } from '../../starColors';
import type { BodyLook } from './types';

export const neutronStar: BodyLook = (p, d) => {
  const color = phaseColor('neutron_star', '#a8dcff');
  p.star({ color, radiusPx: 1, light: 1, haloScale: 2 }, d.sx, d.sy);
  const a = d.time * 4;
  for (let r = 2; r < 8; r++) {
    const alpha = r < 5 ? 1 : 0.5;
    p.rect(
      Math.round(d.sx + Math.cos(a) * r),
      Math.round(d.sy + Math.sin(a) * r),
      1,
      1,
      color,
      alpha,
    );
    p.rect(
      Math.round(d.sx - Math.cos(a) * r),
      Math.round(d.sy - Math.sin(a) * r),
      1,
      1,
      color,
      alpha,
    );
  }
};
