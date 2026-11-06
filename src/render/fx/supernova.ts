// Supernova (colapso del núcleo o Ia): onda hasta donde llega su gas, destello blanco de un
// fotograma, partículas por elemento y sacudida.
import { ejectaRadius, factory } from '../../rules/nucleosynthesis';
import type { EffectModule } from './types';

export const supernova: EffectModule = {
  events: ['supernova', 'supernova_ia'],
  start(fx, at, e, rules) {
    const ia = e.type === 'supernova_ia';
    const kind = ia ? 'supernova_ia' : 'supernova';
    const radius = ejectaRadius(factory(rules, kind), at.mass);
    fx.explosion(at.x, at.y, radius, kind, ia ? '#fff6d0' : '#ffffff');
  },
};
