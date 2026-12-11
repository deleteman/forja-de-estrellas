// Luna templada: rocosa, de un gigante, en la zona templada (anexo 1 § 2, «Pandora»). Es un
// planeta a todos los efectos: si tiene agua y CHNOPS, la vida, las Tribus y la civilización.
import { isTemperate } from '../planets';
import { isIcyMoon } from './icyMoon';
import type { PlanetTypeRule } from './types';

export const temperateMoon: PlanetTypeRule = {
  id: 'temperate_moon',
  cls: 'rocky',
  moon: true,
  test: (f, tempK, rules) =>
    f.moon?.giant === true && isTemperate(tempK, rules) && !isIcyMoon(f, tempK, rules),
};
