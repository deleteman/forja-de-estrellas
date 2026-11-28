// Lo que le quita población a un planeta (fase 9): el clima a +3 y a −2 °C (−25 %, cosechas
// perdidas) y el supervolcán (−15 % durante un turno de cosechas), con la línea de la ficha.
import { describe, expect, it } from 'vitest';
import { CLIMATE } from '../src/rules/climate';
import { rules } from '../src/rules/config';
import { COMPOSITION_LENGTH } from '../src/rules/groups';
import { stageIndex } from '../src/rules/life';
import { DISASTERS } from '../src/rules/naturalDisasters';
import { tileLevel } from '../src/rules/surface';
import { hazardNotes } from '../src/render/ui/hazardText';
import type { Body } from '../src/sim/bodies';
import { createCiv } from '../src/sim/civ';
import { startLife } from '../src/sim/lifeState';
import { eruptAt } from '../src/sim/natural/supervolcano';
import { formPlanets, reclassify, type Planet } from '../src/sim/planets';
import { populationOf } from '../src/sim/population';
import { POPULATION_LOSSES, populationLossFactor, populationLosses } from '../src/sim/populationLoss';
import { planetSurface } from '../src/sim/surface';
import { addStar, createWorld, drainEvents, type World } from '../src/sim/world';

const MY = 1e6;
const ALL = [1, 6, 7, 8, 13, 14, 15, 16, 22, 26, 29, 47, 50, 57, 78, 79, 92];

function setup(): { world: World; star: Body; p: Planet } {
  const world = createWorld(rules, 4);
  const c = new Array<number>(COMPOSITION_LENGTH).fill(0);
  c[0] = 70;
  const star = addStar(world, { mass: 1, x: 40, y: 30, composition: c }, rules);
  const p = formPlanets(world, rules, star, 1)[0]!;
  p.cls = 'rocky';
  p.distance = 1;
  p.heat = 0;
  p.mass = 1;
  p.bars = { iron: 0.2, rock: 0.5, water: 0.12, gases: 0.16, carbon: 0.02 };
  p.elements = [...ALL];
  reclassify(world, rules, p, star);
  world.year = p.bornYear + 2000 * MY;
  startLife(world, p, star);
  const civ = createCiv(world, rules, p, star)!;
  civ.stage = stageIndex('industrial', rules);
  p.life!.stage = civ.stage;
  drainEvents(world);
  return { world, star, p };
}

/** El factor `pop_-25` de climate.json (lo que deja a +3 o −2 °C). */
const CLIMATE_KEEP = Number(CLIMATE.effects['pop_-25']!.factor);

describe('población que se pierde', () => {
  it('cada causa es una entrada de la tabla', () => {
    expect(POPULATION_LOSSES.map((l) => l.id)).toEqual(['climate', 'supervolcano']);
  });

  it('el clima: −25 % a +3 y a −2 °C; nada a +2 ni a 0', () => {
    const { world, p } = setup();
    expect(CLIMATE_KEEP).toBe(0.75);
    for (const [level, keep] of [
      [0, 1],
      [2, 1],
      [3, CLIMATE_KEEP],
      [4, CLIMATE_KEEP],
      [-1, 1],
      [-2, CLIMATE_KEEP],
    ] as const) {
      p.climateLevel = level;
      expect(populationLossFactor(world, p)).toBeCloseTo(keep);
    }
  });

  it('la población inteligente baja de verdad en la misma proporción', () => {
    const { world, p } = setup();
    p.climateLevel = 0;
    const before = populationOf(world, rules, p).intelligent;
    expect(before).toBeGreaterThan(0);
    p.climateLevel = 3;
    expect(populationOf(world, rules, p).intelligent).toBeCloseTo(before * CLIMATE_KEEP, -2);
  });

  it('el supervolcán: −15 % durante un turno de cosechas y luego vuelve', () => {
    const { world, star, p } = setup();
    const map = planetSurface(world, rules, p, star);
    const tile = map.rel.findIndex((r) => tileLevel(r, rules.surface) === 'mountain');
    eruptAt(world, rules, p, star, tile);
    const d = DISASTERS.supervolcano;
    expect(d.popLoss).toBe(0.15);
    expect(populationLossFactor(world, p)).toBeCloseTo(1 - d.popLoss);
    world.year += (d.harvestMy - 1) * MY;
    expect(populationLossFactor(world, p)).toBeCloseTo(1 - d.popLoss);
    world.year += 2 * MY;
    expect(populationLossFactor(world, p)).toBe(1);
  });

  it('las dos a la vez se multiplican, y la ficha dice cuánto y por qué', () => {
    const { world, star, p } = setup();
    const map = planetSurface(world, rules, p, star);
    eruptAt(world, rules, p, star, map.rel.findIndex((r) => r > 0));
    p.climateLevel = -2;
    const keep = CLIMATE_KEEP * (1 - DISASTERS.supervolcano.popLoss);
    expect(populationLossFactor(world, p)).toBeCloseTo(keep);
    expect(populationLosses(world, p).map((l) => l.id)).toEqual(['climate', 'supervolcano']);
    const share = Math.round((1 - keep) * 100);
    expect(hazardNotes(world, rules, p)).toContain(
      `Población −${share} %: el clima y cosechas perdidas por el supervolcán`,
    );
  });

  it('sin civilización la ficha no habla de población; un gigante no pierde por el clima', () => {
    const { world, p } = setup();
    p.climateLevel = 3;
    p.life!.civId = null;
    p.life!.peoples = [];
    expect(hazardNotes(world, rules, p).some((t) => t.startsWith('Población'))).toBe(false);
    p.cls = 'giant';
    expect(populationLossFactor(world, p)).toBe(1);
  });
});
