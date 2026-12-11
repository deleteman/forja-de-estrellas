// Empujar: arrastra desde un cuerpo y suéltalo; sale disparado en la dirección del gesto.
// Los cuerpos pesados cuestan más de mover. En un sistema, arrastra planetas de órbita.
import { pushImpulse } from '../../sim/godPowers';
import { MOONS } from '../../rules/moons';
import { crashMoon, freeMoon } from '../../sim/moonPowers';
import { movePlanet } from '../../sim/planets';
import type { Power } from './types';

// La regla vive en la simulación: la galáctica aparta su estrella con la misma (sim/galactic/).
export { pushImpulse };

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
  // Con zoom, una luna: contra su planeta (choque medio) o fuera de él (planeta del sistema).
  dropMoon(env, moon, drop) {
    if (drop.kind === 'stay') return;
    const outcome =
      drop.kind === 'planet'
        ? crashMoon(env.world, moon)
        : freeMoon(env.world, env.rules, moon, drop.distanceAU);
    if (outcome === 'ejected') env.notify('¡Fuera del sistema!');
    else if (outcome === 'busy') env.notify('Espera a que acabe el choque');
    else if (outcome === 'moved' && moon.thaw) {
      env.notify(`Se deshiela: oceánico en ${MOONS.powers.thawMy} M años`);
    } else if (outcome === 'moved') env.notify('Ya no es una luna: gira alrededor de la estrella');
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
