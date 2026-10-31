// Comprimir: mientras el dedo está apoyado, el gas se junta en una protoestrella que lo sigue.
// Al soltar se enciende (o queda en enana marrón, o el gas vuelve si no llegaba a nada).
// Si el gesto empieza encima de una estrella, el gas la alimenta y crece en directo.
import { starRadius, starTypeForMass } from '../../rules/stars';
import type { Body } from '../../sim/bodies';
import {
  compressFraction,
  createProtostar,
  feedStar,
  finishFeeding,
  gatherGas,
  protostarOutcome,
  releaseProtostar,
  type Protostar,
} from '../../sim/protostar';
import { drawRing, starLook, starSprite } from '../../render/starLayer';
import type { Power } from './types';

let proto: Protostar | null = null;
let fed: { star: Body; fromMass: number; fromType: string } | null = null;

export const compress: Power = {
  id: 'compress',
  label: 'Comprimir',
  short: 'Juntar',
  icon: 'compress',
  category: 'create',
  start(_env, g) {
    if (g.body) {
      fed = { star: g.body, fromMass: g.body.mass, fromType: g.body.type };
      proto = null;
    } else {
      proto = createProtostar(g.x, g.y);
      fed = null;
    }
  },
  hold(env, g, dt) {
    const fraction = compressFraction(env.rules, dt);
    if (fed) {
      feedStar(env.world, env.rules, fed.star, g.x, g.y, fraction);
      return;
    }
    if (!proto) proto = createProtostar(g.x, g.y);
    gatherGas(env.world, env.rules, proto, g.x, g.y, fraction);
  },
  end(env) {
    if (fed) finishFeeding(env.world, fed.star, fed.fromMass, fed.fromType);
    if (proto) releaseProtostar(env.world, env.rules, proto);
    proto = null;
    fed = null;
  },
  draw({ ctx, camera, env, timeSec }, g) {
    if (!g) return;
    const [fx, fy] = camera.toScreen(g.x, g.y);
    drawRing(ctx, fx, fy, env.rules.gas.compressRadius * camera.cellPx, '#c9a0ff');
    if (!proto || proto.mass <= 0) return;

    const [sx, sy] = camera.toScreen(proto.x, proto.y);
    const outcome = protostarOutcome(proto.mass, env.rules);
    const pulse = 0.5 + 0.5 * Math.sin(timeSec * (outcome === 'star' ? 10 : 4));
    const rpx = starRadius(proto.mass, env.rules) * camera.cellPx;
    // Antes de encender es una bola oscura; lista para encender ya enseña su color.
    const color =
      outcome === 'star'
        ? starLook(starTypeForMass(proto.mass, env.rules.stars.bands)).color
        : '#5a2030';
    const light = outcome === 'star' ? 0.55 + 0.25 * pulse : 0.35 + 0.15 * pulse;
    const sprite = starSprite(color, rpx, light);
    ctx.drawImage(sprite, Math.round(sx - sprite.width / 2), Math.round(sy - sprite.height / 2));
  },
};
