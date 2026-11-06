// Cómo se ve cada fase en el mapa. Añadir una fase nueva es un archivo con su BodyLook y una línea
// aquí (el tipo Record obliga a que no falte ninguna).
import type { Phase } from '../../../sim/bodies';
import { blackHole } from './blackHole';
import { ironFlash } from './ironFlash';
import { mainSequence } from './mainSequence';
import { nebulaCore } from './nebulaCore';
import { neutronStar } from './neutronStar';
import { redGiant } from './redGiant';
import type { BodyLook } from './types';
import { whiteDwarf } from './whiteDwarf';

export const BODY_LOOKS: Readonly<Record<Phase, BodyLook>> = {
  main_sequence: mainSequence,
  brown_dwarf: mainSequence,
  red_giant: redGiant,
  iron_flash: ironFlash,
  nebula: nebulaCore,
  white_dwarf: whiteDwarf,
  neutron_star: neutronStar,
  black_hole: blackHole,
};
