// La población se multiplica por `factor` (los −25 % de +3 °C y de −2 °C).
import type { EffectKind } from '../types';

export const populationKind: EffectKind = {
  id: 'population',
  apply(acc, spec) {
    acc.popFactor *= Number(spec.factor ?? 1);
  },
};
