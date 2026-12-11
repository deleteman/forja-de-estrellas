// Luna volcánica (como Ío): un llano de azufre con lagos de lava.
import { between, ring, type MoonSurfaceStyle, type SurfaceMarks } from './types';

export const sulfurSurface: MoonSurfaceStyle = {
  id: 'sulfur',
  marks(rnd, cols, rows, m) {
    const out: SurfaceMarks = new Map();
    for (let n = 0; n < m.lava.count; n++) {
      const ci = Math.floor(rnd() * cols);
      const cj = Math.floor(rnd() * rows);
      const r = between(rnd, m.lava.radius);
      for (const k of ring(ci, cj, r, cols, rows, () => true)) out.set(k, 'lava');
    }
    return out;
  },
};
