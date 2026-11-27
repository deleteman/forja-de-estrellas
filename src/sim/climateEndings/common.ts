// Lo que comparten los finales del clima: quién se protege y cómo se vuelve a los microbios.
import { hasAbility } from '../../rules/civs';
import type { Rules } from '../../rules/config';
import { civPlanets, findCiv, killCiv, leavePlanet, planetCivIds } from '../civ';
import type { Planet } from '../planets';
import type { World } from '../state';

/** ¿Vive en el planeta una civilización con cúpulas? Entonces el clima no le hace nada. */
export function isSheltered(world: World, rules: Rules, p: Planet): boolean {
  return planetCivIds(p).some((id) => {
    const civ = findCiv(world, id);
    return !!civ && hasAbility(civ.stage, 'surviveClimate', rules);
  });
}

/**
 * De la vida del planeta solo quedan los microbios: cada civilización que vivía en él muere (si
 * era su único planeta) o lo deja. Devuelve los nombres de las civilizaciones que lo perdieron.
 */
export function cullToMicrobes(world: World, rules: Rules, p: Planet, cause: string): string[] {
  const names: string[] = [];
  for (const id of [...planetCivIds(p)]) {
    const civ = findCiv(world, id);
    if (!civ) continue;
    names.push(civ.name);
    if (civPlanets(world, civ).length <= 1) killCiv(world, rules, civ, cause);
    else leavePlanet(world, p, id);
  }
  if (p.life) {
    p.life.stage = 0;
    p.life.stageYears = 0;
    p.life.civId = null;
    p.life.peoples = undefined;
  }
  return names;
}
