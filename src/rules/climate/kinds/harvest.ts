// Una franja de latitud se queda sin cosechas.
import type { EffectKind } from '../types';

export const harvestKind: EffectKind = {
  id: 'harvest',
  apply(acc, spec) {
    const band = String(spec.band ?? 'all');
    if (!acc.harvestLost.includes(band)) acc.harvestLost.push(band);
  },
};
