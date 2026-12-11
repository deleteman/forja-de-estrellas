// Mundo de prueba de la terraformación: una Espacial con su planeta natal, una colonia y una bola de
// nieve en su sistema (tests/terraform.test.ts y tests/terraformGod.test.ts).
import { rules } from '../../src/rules/config';
import { COMPOSITION_LENGTH } from '../../src/rules/groups';
import { stageIndex } from '../../src/rules/life';
import type { Body } from '../../src/sim/bodies';
import { createCiv } from '../../src/sim/civ';
import { colonize } from '../../src/sim/expansion';
import { startLife } from '../../src/sim/life';
import { formPlanets, type Planet } from '../../src/sim/planets';
import { projectOn, updateTerraform } from '../../src/sim/terraform';
import { addStar, createWorld, drainEvents, type World } from '../../src/sim/world';

export const ALL = [1, 6, 7, 8, 13, 14, 15, 16, 22, 26, 29, 47, 50, 57, 78, 79, 92];
export const MY = 1e6;

export function sun(world: World, x: number, y: number): Body {
  const c = new Array<number>(COMPOSITION_LENGTH).fill(0);
  c[0] = 70;
  return addStar(world, { mass: 1, x, y, composition: c }, rules);
}

export function planet(
  world: World,
  star: Body,
  type: string,
  au: number,
  cls: 'rocky' | 'giant' = 'rocky',
) {
  const p = formPlanets(world, rules, star, 1)[0]!;
  // Sin las lunas que nacen con él: cada prueba pone las suyas.
  world.moons = world.moons.filter((m) => m.hostPlanetId !== p.id);
  p.cls = cls;
  p.type = type;
  p.distance = au;
  p.heat = 0;
  p.bars = { iron: 0.2, rock: 0.5, water: 0.12, gases: 0.16, carbon: 0.02 };
  p.elements = [...ALL];
  return p;
}

/** Bola de nieve seca, sin aire y sin fósforo: le faltan los cuatro pasos. */
export function frozen(p: Planet): Planet {
  p.type = 'snowball';
  p.bars = { iron: 0.3, rock: 0.7, water: 0, gases: 0, carbon: 0 };
  p.elements = ALL.filter((z) => z !== 15);
  return p;
}

/** Una Espacial con su planeta natal, una colonia y una bola de nieve en su sistema. */
export function spaceWorld(personality = 'peaceful') {
  const world = createWorld(rules, 5);
  for (const z of ALL) world.discovered[z] = { year: 0, factory: 'test', names: [] };
  const star = sun(world, 20, 20);
  const home = planet(world, star, 'ocean', 1);
  const colony = planet(world, star, 'rocky', 1.2);
  const ice = frozen(planet(world, star, 'snowball', 3));
  world.planets = [home, colony, ice];
  world.moons = [];
  startLife(world, home, star);
  const civ = createCiv(world, rules, home, star, undefined, { personality })!;
  civ.stage = stageIndex('space', rules);
  civ.stageYears = 100 * MY;
  home.life!.stage = civ.stage;
  colony.elements = [...ALL];
  colonize(world, civ, colony, star, 'planet');
  drainEvents(world);
  return { world, star, home, colony, ice, civ };
}

/** Avanza la obra de `p.id` a saltos de 10 M años hasta acabar; devuelve los años que tardó. */
export function runToEnd(world: World, p: Planet, limitMy = 2000): number {
  const start = world.year;
  for (let i = 0; i < limitMy / 10 && projectOn(world, p.id); i++) {
    world.year += 10 * MY;
    updateTerraform(world, rules, 10 * MY);
  }
  return world.year - start;
}

