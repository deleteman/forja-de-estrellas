// Nivel del mar en niveles de relieve (LEVELS de rules/surface.ts): el umbral más lejano manda.
import type { EffectKind } from '../types';

export const seaKind: EffectKind = {
  id: 'sea',
  apply(acc, spec) {
    acc.sea = Number(spec.levels ?? 0);
  },
};
