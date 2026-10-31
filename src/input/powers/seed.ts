// Sembrar elemento: pinta en el gas un elemento que ya existe en este universo. Al elegir el
// poder (o tocarlo otra vez) se abre la lista de elementos forjados.
import { elementByZ } from '../../rules/elements';
import { seedElement } from '../../sim/godPowers';
import { drawRing } from '../../render/starLayer';
import { drawText } from '../../render/font';
import type { Power } from './types';

export const seed: Power = {
  id: 'seed',
  label: 'Sembrar',
  icon: 'seed',
  category: 'create',
  needsElement: true,
  onReselect(env) {
    env.openElementPicker();
  },
  start(env) {
    if (env.seedZ() === null) {
      env.notify('Elige primero qué elemento sembrar');
      env.openElementPicker();
    }
  },
  hold(env, g, dt) {
    const z = env.seedZ();
    if (z !== null) seedElement(env.world, env.rules, z, g.x, g.y, env.brushRadius(), dt);
  },
  draw({ ctx, camera, env }, g) {
    if (!g) return;
    const [sx, sy] = camera.toScreen(g.x, g.y);
    drawRing(ctx, sx, sy, env.brushRadius() * camera.cellPx, '#ffd27a');
    const z = env.seedZ();
    if (z !== null) drawText(ctx, elementByZ(z)?.symbol ?? '', sx, sy - 3, '#ffd27a', 1, 'center');
  },
};
