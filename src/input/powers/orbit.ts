// Poner en órbita: toca un cuerpo y después aquel alrededor del que debe girar.
import { currentRadius } from '../../sim/bodies';
import { setCircularOrbit } from '../../sim/godPowers';
import { findBody } from '../../sim/world';
import { drawRing } from '../../render/starLayer';
import type { Power } from './types';

let firstId: number | null = null;

// Llega con el rango Arquitecto (fase 6); hasta entonces es gratis.
export const orbit: Power = {
  id: 'orbit',
  label: 'Órbita',
  icon: 'orbit',
  category: 'move',
  tapBody(env, body) {
    const first = firstId === null ? undefined : findBody(env.world, firstId);
    if (!first || first.id === body.id) {
      firstId = body.id;
      env.notify('Ahora toca el centro de la órbita');
      return;
    }
    if (!setCircularOrbit(env.world, env.rules, first, body)) env.notify('Demasiado lejos: su gravedad no llega');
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
    drawRing(ctx, sx, sy, r, '#9affb0');
  },
};
