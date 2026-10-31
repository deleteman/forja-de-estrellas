// Lupa: toca una estrella para entrar en su sistema y ver sus planetas (también con doble toque).
import type { Power } from './types';

export const lens: Power = {
  id: 'lens',
  label: 'Lupa',
  icon: 'lens',
  category: 'info',
  tapBody(env, body) {
    env.openSystem(body);
  },
  tapEmpty(env) {
    env.notify('Toca una estrella para ver sus planetas');
  },
};
