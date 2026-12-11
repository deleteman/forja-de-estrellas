// Lo que puede hacer el dios con una obra de terraformación en curso (anexo 1 § 4, «Cómo influye el
// dios»). Cada poder que influye es una entrada de GOD_HELPS (registry.ts): a qué obras toca y qué
// les hace. Un poder nuevo que ayude o estorbe es un archivo más y una línea en la tabla.
import type { Planet } from '../planets';
import type { World } from '../state';
import type { TerraformProject } from '../terraform';
import type { StepContext } from '../terraformSteps/types';

/** Lo que le hizo el poder a la obra (va en `terraform_helped` y en la historia). */
export type HelpEffect =
  /** Bendecir: el paso en curso tarda la mitad de lo que le quedaba. */
  | 'halved'
  /** Calentar o Enfriar: el paso de la temperatura, hecho de golpe. */
  | 'temperature'
  /** Cometa: un nivel del agua. */
  | 'water'
  /** Sembrar vida: el aire, hecho de golpe. */
  | 'air'
  /** Asteroide: el elemento que faltaba para el suelo. */
  | 'element';

export interface HelpContext extends StepContext {
  project: TerraformProject;
  /** Elemento que lleva el asteroide. */
  z?: number;
}

export interface GodHelp {
  /** Id del poder (el de input/powers). */
  power: string;
  /** Las obras a las que llega tocando este planeta. */
  projects(world: World, planet: Planet): TerraformProject[];
  /**
   * Hace lo suyo (o nada, si lo hace el propio poder, como el agua del cometa) y dice qué fue; null
   * si a esta obra no le sirve. `cancel`: la obra se cancela con esa causa.
   */
  apply(c: HelpContext): HelpEffect | { cancel: string } | null;
}

/** La civilización del planeta tocado (la de su vida o la de su base). */
export function civIdOf(planet: Planet): number | null {
  return planet.life?.civId ?? planet.moon?.base?.civId ?? null;
}
