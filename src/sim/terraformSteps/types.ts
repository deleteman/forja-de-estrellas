// Un paso de la terraformación (anexo 1 § 4) como estrategia: cuántas unidades de obra le faltan
// al planeta, cuánto dura cada una y qué hace cada una de verdad (con las mismas funciones que los
// poderes del dios: Calentar, Cometa, Asteroide). Un paso nuevo es un archivo más y una línea en
// registry.ts; el orden de la tabla es el orden de las obras.
import type { Rules } from '../../rules/config';
import type { Body } from '../bodies';
import type { Civ } from '../civ';
import type { Planet } from '../planets';
import type { World } from '../state';

export type StepId = 'temperature' | 'water' | 'air' | 'soil';

export interface StepContext {
  world: World;
  rules: Rules;
  planet: Planet;
  host: Body;
  /** La civilización que hace la obra (al elegir candidato, la que mira). */
  civ: Civ;
}

export interface TerraformStep {
  id: StepId;
  /** Etiqueta para la ficha y la historia («Temperatura»). */
  label: string;
  /** Unidades que faltan (0: este paso ya está). */
  units(c: StepContext): number;
  /** Millones de años que dura una unidad, sin la personalidad. */
  unitMy(c: StepContext): number;
  /** Hace una unidad de obra. */
  apply(c: StepContext): void;
  /** Si no puede seguir, el elemento que falta en el sistema (para la ficha); si no, null. */
  stuck?(c: StepContext): number | null;
}
