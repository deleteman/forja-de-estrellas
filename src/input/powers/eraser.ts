// Borrador: quita gas bajo el dedo.
import { forEachInCircle, takeFraction } from '../../sim/gas';
import { drawRing } from '../../render/starLayer';
import type { Power } from './types';

export const eraser: Power = {
  id: 'eraser',
  label: 'Borrar',
  icon: 'eraser',
  category: 'create',
  hold(env, g, dt) {
    const { gas } = env.world;
    const f = 1 - Math.exp(-env.rules.gas.eraseRate * dt);
    forEachInCircle(gas, g.x, g.y, env.brushRadius(), (i, weight) => {
      takeFraction(gas, i, f * weight);
    });
  },
  draw({ ctx, camera, env }, g) {
    if (!g) return;
    const [sx, sy] = camera.toScreen(g.x, g.y);
    drawRing(ctx, sx, sy, env.brushRadius() * camera.cellPx, '#ff7a6a');
  },
};
