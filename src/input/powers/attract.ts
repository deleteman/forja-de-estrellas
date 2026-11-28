// Atraer: toca un cuerpo y después otro; se juntan hasta chocar. En la vista de sistema, tocar un
// cinturón y después un planeta lo junta en él (sim/beltPowers.ts).
import { currentRadius } from '../../sim/bodies';
import { gatherBelt } from '../../sim/beltPowers';
import { attract as attractBodies } from '../../sim/godPowers';
import { findBody } from '../../sim/world';
import { drawRing } from '../../render/starLayer';
import type { Power } from './types';

let firstId: number | null = null;
/** El cinturón elegido en la vista de sistema, a la espera del planeta. */
let firstBelt: number | null = null;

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
    firstBelt = null;
  },
  tapBelt(env, belt) {
    firstBelt = belt.id;
    env.notify('Ahora toca el planeta donde se junta');
  },
  tapPlanet(env, planet) {
    const belt = env.world.belts.find((b) => b.id === firstBelt);
    firstBelt = null;
    // Sin cinturón elegido, un toque en un planeta abre su ficha, como siempre.
    if (!belt) return false;
    if (!gatherBelt(env.world, env.rules, belt, planet)) {
      env.notify('Tiene que ser un planeta de su sistema');
    }
    return true;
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
