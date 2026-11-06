// Enana blanca: pequeña y muy blanca; se apaga al enfriarse.
import { brightness } from '../../../sim/bodies';
import { phaseColor } from '../../starColors';
import type { BodyLook } from './types';

export const whiteDwarf: BodyLook = (p, d) => {
  const color = phaseColor('white_dwarf', '#ffffff');
  p.star({ color, radiusPx: 1, light: brightness(d.body, d.rules), haloScale: 1.5 }, d.sx, d.sy);
};
