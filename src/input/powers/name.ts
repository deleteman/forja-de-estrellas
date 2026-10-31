// Nombrar: toca una estrella para ponerle nombre.
import type { Power } from './types';

export const name: Power = {
  id: 'name',
  label: 'Nombrar',
  icon: 'name',
  category: 'info',
  tapBody(env, body) {
    env.askName(body);
  },
};
