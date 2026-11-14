// Una habilidad de la civilización galáctica (fase 8, docs/gdd/07-vida.md «Interestelares y
// galácticas»). Cada una es un módulo registrado en registry.ts; su etapa está en
// `life.abilities` y sus números en `life.galactic`. Todas usan las funciones de los poderes del
// dios (Empujar, Comprimir, el disco de siempre), nunca un camino propio.
import type { Rules } from '../../rules/config';
import type { Ability } from '../../rules/civs';
import type { Civ } from '../civ';
import type { World } from '../state';

export interface GalacticAbility {
  /** La clave de `life.abilities` que dice desde qué etapa la tiene. */
  ability: Ability;
  /** Lo intenta una vez en sus sistemas. true si hizo algo (con su evento). */
  act(world: World, rules: Rules, civ: Civ): boolean;
}
