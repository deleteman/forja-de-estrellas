// Provocar supernova: toca una estrella de más de 8 soles y explota ya.
import { provokeSupernova } from '../../sim/godPowers';
import { planetsOf } from '../../sim/planets';
import { mayErase } from './confirm';
import type { Power } from './types';

export const supernova: Power = {
  id: 'supernova',
  label: 'Supernova',
  short: 'Estalla',
  icon: 'boom',
  category: 'destroy',
  requires: 'power:supernova',
  tapBody(env, body) {
    if (!mayErase(env, planetsOf(env.world, body.id))) return;
    if (!provokeSupernova(env.world, env.rules, body)) {
      env.notify('Solo estrellas vivas de más de 8 soles');
    }
  },
  tapEmpty(env) {
    env.notify('Toca una estrella muy grande');
  },
};
