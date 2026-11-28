// Tabla de catástrofes que pasan solas. Una nueva es un archivo en esta carpeta, sus números en
// data/climate.json `disasters` y una línea aquí. (El deshielo brusco no va aquí: no se tira, lo
// dispara cruzar +2 °C; está en flashMelt.ts y lo llama sim/climate.ts.)
import { beltImpact } from './beltImpact';
import { bombardment } from './bombardment';
import { supervolcano } from './supervolcano';
import type { NaturalDisaster } from './types';

export const NATURAL_DISASTERS: readonly NaturalDisaster[] = [
  bombardment,
  supervolcano,
  beltImpact,
];
