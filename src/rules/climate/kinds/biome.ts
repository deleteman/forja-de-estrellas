// Biomas que cambian por latitud: se acumulan (a +3 siguen los de +1 y +2).
import type { EffectKind } from '../types';

export const biomeKind: EffectKind = {
  id: 'biome',
  apply(acc, spec) {
    acc.biomes.push({
      from: String(spec.from ?? '*'),
      to: String(spec.to ?? ''),
      band: String(spec.band ?? 'all'),
    });
  },
};
