// Pincel de gas: pinta hidrógeno (con su helio primordial) bajo el dedo; con la ley de
// metalicidad inicial, ya lleva algo de los demás elementos.
import { paintMix } from '../../rules/laws';
import { addGasAt, forEachInCircle } from '../../sim/gas';
import { emit } from '../../sim/world';
import { drawRing } from '../../render/starLayer';
import type { Power, PowerEnv } from './types';

let painted = 0;

export function paint(env: PowerEnv, x: number, y: number, radius: number, dtSec: number): number {
  const { gas } = env.world;
  const { paintRate, maxDensity } = env.rules.gas;
  const mix = paintMix(env.rules);
  let added = 0;
  forEachInCircle(gas, x, y, radius, (i, weight) => {
    added += addGasAt(gas, i, paintRate * weight * dtSec, mix, maxDensity);
  });
  return added;
}

export const brush: Power = {
  id: 'brush',
  label: 'Pincel',
  icon: 'brush',
  category: 'create',
  start() {
    painted = 0;
  },
  hold(env, g, dt) {
    painted += paint(env, g.x, g.y, env.brushRadius(), dt);
  },
  end(env, g) {
    if (painted > 0) {
      const solar = painted * env.rules.gas.gasToSolar;
      emit(env.world, { type: 'gas_painted', amount: solar, x: g.x, y: g.y });
    }
    painted = 0;
  },
  draw({ ctx, camera, env }, g) {
    if (!g) return;
    const [sx, sy] = camera.toScreen(g.x, g.y);
    drawRing(ctx, sx, sy, env.brushRadius() * camera.cellPx, '#9fb4ff');
  },
};
