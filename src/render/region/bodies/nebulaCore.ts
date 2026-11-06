// El núcleo que queda en medio de la nebulosa planetaria: un punto blanco con halo amplio.
import type { BodyLook } from './types';

export const nebulaCore: BodyLook = (p, d) => {
  p.star({ color: '#ffffff', radiusPx: 1, light: 1, haloScale: 2 }, d.sx, d.sy);
};
