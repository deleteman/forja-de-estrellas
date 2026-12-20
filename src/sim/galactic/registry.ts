// Las habilidades de la civilización galáctica, en tabla. Añadir una es un módulo nuevo, su clave
// en `life.abilities` y una línea aquí. Cada `life.galactic.everyMy` (con su ritmo de expansión),
// cada civilización que las tenga prueba cada una una vez, en este orden: primero se protege.
import type { Rules } from '../../rules/config';
import { civBias, hasAbility } from '../../rules/civs';
import type { World } from '../state';
import { formPlanet } from './formPlanet';
import { igniteStar } from './igniteStar';
import { recyclePlanet } from './recyclePlanet';
import { shieldStar } from './shieldStar';
import type { GalacticAbility } from './types';

export const GALACTIC_ABILITIES: readonly GalacticAbility[] = [
  shieldStar,
  igniteStar,
  formPlanet,
  recyclePlanet,
];

/** Cada comprobación de la vida (sim/life.ts), tras la expansión. */
export function updateGalactic(world: World, rules: Rules, years: number): void {
  for (const civ of [...world.civs]) {
    const own = GALACTIC_ABILITIES.filter((a) => hasAbility(civ.stage, a.ability, rules));
    if (own.length === 0) continue;
    civ.galacticYears = (civ.galacticYears ?? 0) + years;
    const pace = civBias(civ.personality, civ.race, rules, civ.lean).expansionPace;
    if (civ.galacticYears < rules.life.galactic.everyMy * 1e6 * pace) continue;
    civ.galacticYears = 0;
    for (const a of own) {
      if (!world.civs.includes(civ)) break;
      a.act(world, rules, civ);
    }
  }
}
