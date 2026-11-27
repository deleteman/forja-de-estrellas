// Las ciudades y puertos de la costa se pierden (al subir el mar).
import type { EffectKind } from '../types';

export const coastKind: EffectKind = {
  id: 'coast',
  apply(acc) {
    acc.coastLost = true;
  },
};
