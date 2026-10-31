// Contrato de los destinos de estrella (patrón estrategia). Cada tipo de estrella o de cadáver
// tiene su módulo con `update`, que decide cuándo cambia de fase.
import type { Rules } from '../../rules/config';
import type { Body } from '../bodies';
import type { World } from '../state';

export interface FateContext {
  world: World;
  rules: Rules;
  /** Años que acaban de pasar en este paso. */
  years: number;
  /** Segundos reales que cubre este paso (para el parpadeo de hierro y la nebulosa). */
  seconds: number;
}

export interface Fate {
  update(star: Body, ctx: FateContext): void;
}
