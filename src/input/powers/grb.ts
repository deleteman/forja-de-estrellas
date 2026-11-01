// Estallido de rayos gamma: arrastra desde un punto; el rayo sale en esa dirección y esteriliza
// los planetas de las estrellas que cruza.
import { fireGrb, planetsInRay } from '../../sim/lifePowers';
import { mayErase } from './confirm';
import type { Power } from './types';

/** Arrastre mínimo (celdas) para saber hacia dónde apuntar. */
const MIN_DRAG = 1;

export const grb: Power = {
  id: 'grb',
  label: 'Rayos gamma',
  short: 'Gamma',
  icon: 'ray',
  category: 'destroy',
  // Lo da el rango Dios de las estrellas, que llega en la fase 6: de momento está libre.
  tapEmpty(env) {
    env.notify('Arrastra para apuntar el rayo');
  },
  tapBody(env) {
    env.notify('Arrastra para apuntar el rayo');
  },
  end(env, g) {
    const dx = g.x - g.startX;
    const dy = g.y - g.startY;
    if (Math.hypot(dx, dy) < MIN_DRAG) {
      env.notify('Arrastra para apuntar el rayo');
      return;
    }
    const hit = planetsInRay(env.world, env.rules, g.startX, g.startY, dx, dy);
    if (!mayErase(env, hit)) return;
    fireGrb(env.world, env.rules, g.startX, g.startY, dx, dy);
  },
  draw({ ctx, camera, env }, g) {
    if (!g) return;
    const dx = g.x - g.startX;
    const dy = g.y - g.startY;
    const len = Math.hypot(dx, dy);
    if (len < MIN_DRAG) return;
    const reach = env.rules.life.grb.lengthCells;
    const [x0, y0] = camera.toScreen(g.startX, g.startY);
    const [x1, y1] = camera.toScreen(g.startX + (dx / len) * reach, g.startY + (dy / len) * reach);
    const steps = Math.hypot(x1 - x0, y1 - y0);
    ctx.fillStyle = '#b07aff';
    for (let t = 0; t < steps; t += 4) {
      ctx.fillRect(
        Math.round(x0 + ((x1 - x0) * t) / steps),
        Math.round(y0 + ((y1 - y0) * t) / steps),
        1,
        1,
      );
    }
  },
};
