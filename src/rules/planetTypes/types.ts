// Contrato de los tipos de planeta (patrón estrategia). Cada tipo es un módulo con su prueba;
// registry.ts los ordena y el primero que acepta el planeta decide su tipo.
import type { Rules } from '../config';
import type { PlanetClass, PlanetFacts } from '../planets';

export interface PlanetTypeRule {
  id: string;
  /** A qué clase de planeta se aplica. */
  cls: PlanetClass;
  /** Tipo de luna (MOON_TYPES): solo se prueba con las lunas, y ellas solo con estos. */
  moon?: boolean;
  /** ¿Es de este tipo? `tempK` ya lleva los escalones de calor. */
  test(f: PlanetFacts, tempK: number, rules: Rules): boolean;
}
