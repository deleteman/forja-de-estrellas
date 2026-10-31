// Tabla de destinos: qué módulo gobierna cada tipo de estrella viva y cada cadáver.
// Un tipo nuevo es un archivo nuevo más una línea aquí.
import { lowMassFate, nebulaFate } from './lowMass';
import { massiveFate } from './massive';
import { blackHoleFate, neutronStarFate, whiteDwarfFate } from './remnants';
import type { Fate } from './types';

/** Las enanas marrones solo se apagan y las rojas viven más que el universo. */
const quietFate: Fate = { update() {} };

export const FATES: Record<string, Fate> = {
  brown_dwarf: quietFate,
  red_dwarf: quietFate,
  sunlike: lowMassFate,
  white: lowMassFate,
  blue_giant: massiveFate,
  hypergiant: massiveFate,
};

export const REMNANT_FATES: Record<string, Fate> = {
  white_dwarf: whiteDwarfFate,
  neutron_star: neutronStarFate,
  black_hole: blackHoleFate,
  nebula: nebulaFate,
};
