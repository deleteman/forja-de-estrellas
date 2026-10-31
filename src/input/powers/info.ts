// Inspeccionar: la ficha de lo que toques (una estrella o una celda de gas).
import type { Power } from './types';

export const info: Power = {
  id: 'info',
  label: 'Ficha',
  icon: 'info',
  category: 'info',
  tapEmpty(env, x, y) {
    env.openGasSheet(x, y);
  },
};
