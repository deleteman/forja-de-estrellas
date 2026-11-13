// Vida que trae un escenario (sección 12 del GDD): solo la etapa de cada planeta. Al abrirlo la
// vida sigue desde ahí; si la etapa es de civilización, nace una nueva (nombre, raza y bandera
// con su propio azar). Las civilizaciones no viajan enteras: sus sistemas y alianzas se rehacen.
import type { Rules } from '../rules/config';
import { stageIndex } from '../rules/life';
import type { Body } from './bodies';
import { createCiv } from './civ';
import { startLife } from './lifeState';
import type { Planet } from './planets';
import type { World } from './state';

/** Origen de la vida que llega con un escenario (texto en la historia del planeta). */
export const SCENARIO_ORIGIN = 'scenario';

/** Pone en el planeta vida en la etapa `stage` (índice en rules.life.stages). */
export function restoreLife(
  world: World,
  rules: Rules,
  p: Planet,
  host: Body,
  stage: number,
): void {
  const last = rules.life.stages.length - 1;
  const at = Math.min(last, Math.max(0, Math.floor(stage)));
  startLife(world, p, host, SCENARIO_ORIGIN);
  const civFrom = stageIndex(rules.life.civFrom, rules);
  if (at < civFrom) {
    p.life!.stage = at;
    return;
  }
  p.life!.stage = civFrom - 1;
  const civ = createCiv(world, rules, p, host);
  if (!civ) return;
  // La etapa de la civilización manda; la del planeta va con ella.
  civ.stage = at;
  p.life!.stage = at;
}
