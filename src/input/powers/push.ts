// Empujar: arrastra desde un cuerpo y suéltalo; sale disparado en la dirección del gesto.
// Los cuerpos pesados cuestan más de mover. En un sistema, arrastra planetas de órbita.
import type { Body } from '../../sim/bodies';
import type { Rules } from '../../rules/config';
import { movePlanet } from '../../sim/planets';
import type { Power } from './types';

/** Velocidad (celdas/paso) que gana un cuerpo al empujarlo con un arrastre de (dx, dy) celdas. */
export function pushImpulse(body: Body, dx: number, dy: number, rules: Rules): [number, number] {
  const k = rules.powers.pushStrength / Math.sqrt(Math.max(body.mass, 0.01));
  return [dx * k, dy * k];
}

export const push: Power = {
  id: 'push',
  label: 'Empujar',
  icon: 'push',
  category: 'move',
  requires: 'power:push',
  needsBody: true,
  // En la vista de sistema: arrastra un planeta a otra órbita, contra otro o fuera del sistema.
  dropPlanet(env, planet, distanceAU) {
    const outcome = movePlanet(env.world, env.rules, planet, distanceAU);
    if (outcome === 'ejected') env.notify('¡Fuera del sistema!');
    else if (outcome === 'busy') env.notify('Espera a que acabe el choque');
    // Un choque no se anuncia: se ve (sim/impacts.ts y la vista de sistema).
  },
  end(env, g) {
    if (!g.body) return;
    const [ix, iy] = pushImpulse(g.body, g.x - g.body.x, g.y - g.body.y, env.rules);
    g.body.vx += ix;
    g.body.vy += iy;
  },
  draw({ ctx, camera }, g) {
    if (!g?.body) return;
    const [x0, y0] = camera.toScreen(g.body.x, g.body.y);
    const [x1, y1] = camera.toScreen(g.x, g.y);
    const len = Math.hypot(x1 - x0, y1 - y0);
    ctx.fillStyle = '#ffd65a';
    for (let t = 0; t < len; t += 3) {
      ctx.fillRect(
        Math.round(x0 + ((x1 - x0) * t) / len),
        Math.round(y0 + ((y1 - y0) * t) / len),
        1,
        1,
      );
    }
    ctx.fillRect(Math.round(x1) - 1, Math.round(y1) - 1, 3, 3);
  },
};
