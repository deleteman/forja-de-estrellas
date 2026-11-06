// Agujero negro: disco negro sobre un resplandor del color del anillo, con un anillo de puntos
// brillantes que gira despacio.
import { phaseColor } from '../../starColors';
import type { BodyLook } from './types';

export const blackHole: BodyLook = (p, d) => {
  const r = Math.max(2, Math.round(d.rpx));
  const ring = phaseColor('black_hole', '#ffb060');
  p.star({ color: ring, radiusPx: r + 1, light: 0.6, haloScale: 1.6 }, d.sx, d.sy);
  const cx = Math.round(d.sx);
  const cy = Math.round(d.sy);
  for (let y = -r; y <= r; y++) {
    const w = Math.floor(Math.sqrt(r * r - y * y));
    p.rect(cx - w, cy + y, w * 2 + 1, 1, '#000000');
  }
  const n = Math.max(8, r * 4);
  for (let i = 0; i < n; i += 2) {
    const a = (i / n) * Math.PI * 2 + d.time * 0.8;
    p.rect(
      Math.round(d.sx + Math.cos(a) * (r + 1)),
      Math.round(d.sy + Math.sin(a) * (r + 1)),
      1,
      1,
      '#fff1d0',
    );
  }
};
