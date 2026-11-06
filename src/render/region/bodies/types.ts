// Aspecto de un cuerpo en el mapa según su fase: una estrategia por fase, registrada en registry.ts.
import type { Rules } from '../../../rules/config';
import type { Body } from '../../../sim/bodies';
import type { Painter } from '../../painter';

export interface BodyDraw {
  body: Body;
  rules: Rules;
  /** Centro en pantalla. */
  sx: number;
  sy: number;
  /** Radio actual en píxeles. */
  rpx: number;
  /** Color de su tipo (data/stars.json). */
  base: string;
  /** Segundos de reloj real. */
  time: number;
}

export type BodyLook = (p: Painter, d: BodyDraw) => void;
