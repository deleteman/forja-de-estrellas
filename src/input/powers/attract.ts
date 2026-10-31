// Atraer: toca un cuerpo y después otro; se juntan hasta chocar.
import { currentRadius } from '../../sim/bodies';
import { attract as attractBodies } from '../../sim/godPowers';
import { findBody } from '../../sim/world';
import { drawRing } from '../../render/starLayer';
import type { Power } from './types';

let firstId: number | null = null;

export const attract: Power = {
  id: 'attract',
  label: 'Atraer',
  icon: 'attract',
  category: 'move',
  requires: 'power:attract',
  tapBody(env, body) {
    const first = firstId === null ? undefined : findBody(env.world, firstId);
    if (!first || first.id === body.id) {
      firstId = body.id;
      env.notify('Ahora toca el otro cuerpo');
      return;
    }
    attractBodies(env.world, first, body);
    firstId = null;
  },
  tapEmpty() {
    firstId = null;
  },
  draw({ ctx, camera, env, timeSec }) {
    if (firstId === null) return;
    const body = findBody(env.world, firstId);
    if (!body) {
      firstId = null;
      return;
    }
    const [sx, sy] = camera.toScreen(body.x, body.y);
    const r = currentRadius(body, env.rules) * camera.cellPx + 4 + Math.sin(timeSec * 6);
    drawRing(ctx, sx, sy, r, '#7af0ff');
  },
};
