// La leyenda de la vista de sistema explica las marcas de vida de los planetas (puntito verde,
// luces de civilización, nave que coloniza), solo las que hay en ese sistema.
import { describe, expect, it } from 'vitest';
import { rules } from '../src/rules/config';
import { COMPOSITION_LENGTH } from '../src/rules/groups';
import { stageIndex } from '../src/rules/life';
import { lifeLegend } from '../src/render/lifeMarks';
import { createCiv } from '../src/sim/civ';
import { startLife } from '../src/sim/life';
import { formPlanets } from '../src/sim/planets';
import { addStar, createWorld } from '../src/sim/world';

function system() {
  const world = createWorld(rules, 3);
  const c = new Array<number>(COMPOSITION_LENGTH).fill(0);
  c[0] = 70;
  const star = addStar(world, { mass: 1, x: 40, y: 30, composition: c }, rules);
  const planets = formPlanets(world, rules, star, 3);
  return { world, star, planets };
}

describe('leyenda de las marcas de vida', () => {
  it('sin vida no hay nada que explicar', () => {
    const { world, planets } = system();
    expect(lifeLegend(world, rules, planets)).toEqual([]);
  });

  it('vida, luces de civilización y la nave de la que coloniza', () => {
    const { world, star, planets } = system();
    const [a, b] = planets;
    startLife(world, a!, star);
    expect(lifeLegend(world, rules, planets).map((e) => e.kind)).toEqual(['life']);
    startLife(world, b!, star);
    const civ = createCiv(world, rules, b!, star)!;
    expect(lifeLegend(world, rules, planets).map((e) => e.kind)).toEqual(['life', 'civ']);
    civ.stage = stageIndex(rules.life.abilities.colonize, rules);
    const legend = lifeLegend(world, rules, planets);
    expect(legend.map((e) => e.kind)).toEqual(['life', 'civ', 'ship']);
    expect(legend.find((e) => e.kind === 'ship')!.label).toBe('nave: coloniza');
  });
});
