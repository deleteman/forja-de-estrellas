// Finales del clima (fase 9, anexo 1 § 3): lo que pasa cuando el clima se queda mucho tiempo en
// un extremo. Cada final es un módulo con `update` registrado en registry.ts (patrón estrategia);
// sus números están en data/climate.json `endings.<id>`.
import type { ClimateEndingData } from '../../rules/climate';
import type { Rules } from '../../rules/config';
import type { Body } from '../bodies';
import type { Planet } from '../planets';
import type { World } from '../state';

export interface EndingContext {
  world: World;
  rules: Rules;
  p: Planet;
  host: Body;
  data: ClimateEndingData;
  /** Vive en el planeta una civilización con cúpulas (life.abilities.surviveClimate). */
  sheltered: boolean;
}

export interface ClimateEnding {
  /** Clave en climate.json `endings`. */
  id: string;
  /** Se llama en cada evaluación del clima del planeta, tras apuntar los umbrales. */
  update(ctx: EndingContext): void;
}
