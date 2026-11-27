// Casquetes: el umbral más lejano de 0 manda (menguan, desaparecen, crecen, lo cubren casi todo).
import type { EffectKind } from '../types';

export const capsKind: EffectKind = {
  id: 'caps',
  apply(acc, spec) {
    acc.caps = Number(spec.scale ?? 1);
  },
};
