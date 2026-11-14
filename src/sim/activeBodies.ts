// Cuerpos activos (fase 8): como mucho `chunks.maxActiveBodies` se mueven, se atraen y mueven el
// gas en cada paso. Si hay más, los más cercanos a lo que se ve (`world.watch`) siguen activos y
// los demás se quedan quietos: envejecen igual (updateStars los mira a todos) y pueden chocar si
// otro llega hasta ellos, pero no se mueven, no atraen ni tragan gas, y su gas puede dormir. Sin
// nadie mirando, o con pocos cuerpos, todos activos (la misma lista de siempre). Los perdidos en
// el vacío del infinito (`adrift`), nunca.
import type { Rules } from '../rules/config';
import type { Body } from './bodies';
import type { World } from './state';

export function activeBodies(world: World, rules: Rules): Body[] {
  const max = rules.chunks.maxActiveBodies;
  const { watch } = world;
  // Los perdidos en el vacío (sim/void.ts) no se mueven.
  const bodies = world.bodies.some((b) => b.adrift)
    ? world.bodies.filter((b) => !b.adrift)
    : world.bodies;
  if (bodies.length <= max || !watch) return bodies;
  const cx = (watch.x0 + watch.x1) / 2;
  const cy = (watch.y0 + watch.y1) / 2;
  const near = bodies
    .map((b) => ({ b, d: (b.x - cx) ** 2 + (b.y - cy) ** 2 }))
    .sort((p, q) => p.d - q.d)
    .slice(0, max);
  const keep = new Set(near.map((p) => p.b));
  // En el orden del mundo, para que las parejas salgan siempre igual.
  return bodies.filter((b) => keep.has(b));
}
