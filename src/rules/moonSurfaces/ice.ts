// Luna helada (y con océano bajo el hielo): costra de hielo cruzada por grietas que se tuercen poco
// a poco. Con vida debajo, las grietas brillan (render/moonGlow.ts); Hundir hasta el agua abre el
// hielo (sim/surfaceEdit.ts).
import { between, tileAt, type MoonSurfaceStyle, type SurfaceMarks } from './types';

export const iceSurface: MoonSurfaceStyle = {
  id: 'ice',
  ice: true,
  marks(rnd, cols, rows, m) {
    const out: SurfaceMarks = new Map();
    const c = m.cracks;
    for (let n = 0; n < c.count; n++) {
      let i = rnd() * cols;
      let j = rnd() * rows;
      let a = rnd() * Math.PI * 2;
      const len = between(rnd, c.length);
      for (let s = 0; s < len; s++) {
        const k = tileAt(i, j, cols, rows);
        if (k === null) break;
        out.set(k, 'ice_crack');
        a += (rnd() - 0.5) * c.turn;
        i += Math.cos(a);
        j += Math.sin(a);
      }
    }
    return out;
  },
};
