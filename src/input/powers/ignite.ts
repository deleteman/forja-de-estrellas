// Encender a la fuerza: toca una enana marrón para convertirla en enana roja.
import { forceIgnite } from '../../sim/godPowers';
import type { Power } from './types';

export const ignite: Power = {
  id: 'ignite',
  label: 'Encender',
  icon: 'flame',
  category: 'energy',
  requires: 'power:ignite',
  tapBody(env, body) {
    const result = forceIgnite(env.world, env.rules, body);
    if (result === 'not_brown_dwarf') env.notify('Solo funciona con enanas marrones');
    else if (result === 'no_gas') env.notify('Hace falta más gas alrededor');
  },
  tapEmpty(env) {
    env.notify('Toca una enana marrón');
  },
};
