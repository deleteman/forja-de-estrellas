// Fundiendo hierro: parpadea en blanco, ocho veces por segundo, a punto de estallar.
import type { BodyLook } from './types';

export const ironFlash: BodyLook = (p, d) => {
  const on = Math.floor(d.time * 8) % 2 === 0;
  p.star(
    {
      color: on ? '#ffffff' : d.base,
      radiusPx: d.rpx * (on ? 1.15 : 1),
      light: 1,
      haloScale: on ? 2 : 1.2,
    },
    d.sx,
    d.sy,
  );
};
