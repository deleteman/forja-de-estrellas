// Luna rocosa (y la grande): un campo de cráteres sin mar. Cada cráter es un fondo oscuro con un
// borde claro; los nuevos pisan a los viejos, como en la Luna.
import { between, ring, type MoonSurfaceStyle, type SurfaceMarks } from './types';

export const craterSurface: MoonSurfaceStyle = {
  id: 'craters',
  marks(rnd, cols, rows, m) {
    const out: SurfaceMarks = new Map();
    for (let n = 0; n < m.craters.count; n++) {
      const ci = Math.floor(rnd() * cols);
      const cj = Math.floor(rnd() * rows);
      const r = between(rnd, m.craters.radius);
      for (const k of ring(ci, cj, r, cols, rows, (d) => d === r)) out.set(k, 'crater_rim');
      for (const k of ring(ci, cj, r - 1, cols, rows, () => true)) out.set(k, 'moon_crater');
    }
    return out;
  },
};
