// Borrar cuerpo: toca una estrella o un agujero negro para quitarlo; dentro de un sistema, toca un
// planeta. La estrella se deshace en gas, el agujero se evapora y los planetas sin estrella salen
// despedidos (las reglas están en sim/erase.ts).
import { eraseBody as erase, erasePlanet } from '../../sim/erase';
import { planetsOf } from '../../sim/planets';
import { mayErase } from './confirm';
import type { Power } from './types';

export const eraseBody: Power = {
  id: 'erase_body',
  label: 'Borrar cuerpo',
  short: 'Quitar',
  icon: 'vanish',
  category: 'destroy',
  tapBody(env, body) {
    if (!mayErase(env, planetsOf(env.world, body.id))) return;
    const wasHole = body.phase === 'black_hole';
    erase(env.world, env.rules, body);
    env.notify(wasHole ? 'Se evapora en un destello' : 'Se deshace en gas');
  },
  tapEmpty(env) {
    env.notify('Toca una estrella o un agujero negro (o un planeta, en su sistema)');
  },
  tapPlanet(env, planet) {
    if (!mayErase(env, [planet])) return;
    erasePlanet(env.world, planet);
  },
};
