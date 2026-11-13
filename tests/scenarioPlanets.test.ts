// Escenarios con planetas y vida: una estrella sin lista forma los suyos al abrirse; los que
// viajan vuelven con su distancia, clase, barras y la etapa de su vida (civilización nueva si la
// etapa es de civilización); y montar el universo no deja eventos (no regala logros).
import { describe, expect, it } from 'vitest';
import { rules as base } from '../src/rules/config';
import { paintMix, withLaws } from '../src/rules/laws';
import { stageIndex } from '../src/rules/life';
import {
  scenarioFromWorld,
  scenarioProblem,
  worldFromScenario,
  type Scenario,
} from '../src/share/scenario';
import { restoreLife } from '../src/sim/scenarioLife';
import { formPlanets } from '../src/sim/planets';
import { addStar, createWorld, findBody, type World } from '../src/sim/world';

const rich = withLaws(base, { ...base.laws, initialMetallicity: 1 });

/** Un universo con una estrella como el Sol nacida de gas rico. */
function sunWorld(): { world: World; starId: number } {
  const world = createWorld(base, 1);
  const rules = withLaws(base, world.laws, world.gas);
  for (let z = 1; z <= 30; z++) world.discovered[z] ??= { year: 0, factory: 'bigbang', names: [] };
  const amount = 1 / rules.gas.gasToSolar;
  const composition = paintMix(rich).map((v) => v * amount);
  const star = addStar(world, { mass: 1, x: 20, y: 20, composition }, rules);
  return { world, starId: star.id };
}

describe('planetas de un escenario', () => {
  it('una estrella con metales y sin lista forma sus planetas al abrirse, sin esperar al disco', () => {
    const { world } = sunWorld();
    const s = scenarioFromWorld(world, base.laws, { name: 'x', description: '' });
    delete s.bodies[0]!.pl;
    const open = worldFromScenario(s, base, 5);
    expect(open.planets.length).toBeGreaterThan(0);
    expect(open.disks).toEqual([]);
  });

  it('una estrella de hidrógeno puro no tiene planetas', () => {
    const world = createWorld(base, 1);
    addStar(world, { mass: 1, x: 10, y: 10 }, base);
    const s = scenarioFromWorld(world, base.laws, { name: 'x', description: '' });
    expect(worldFromScenario(s, base, 5).planets).toEqual([]);
  });

  it('los planetas viajan con su distancia, clase y barras', () => {
    const { world, starId } = sunWorld();
    const rules = withLaws(base, world.laws, world.gas);
    formPlanets(world, rules, findBody(world, starId)!, 4);
    const s = scenarioFromWorld(world, base.laws, { name: 'x', description: '' });
    const open = worldFromScenario(s, base, 9);
    const a = world.planets.map((p) => [p.cls, Math.round(p.distance * 100) / 100]);
    const b = open.planets.map((p) => [p.cls, p.distance]);
    expect(b).toEqual(a);
    expect(open.planets[0]!.bars.water).toBeCloseTo(world.planets[0]!.bars.water, 3);
    expect(open.planets[0]!.elements.length).toBeGreaterThan(0);
  });

  it('la lista vacía es «sin planetas» (no forma otros)', () => {
    const { world } = sunWorld();
    const s = scenarioFromWorld(world, base.laws, { name: 'x', description: '' });
    expect(s.bodies[0]!.pl).toEqual([]);
    expect(worldFromScenario(s, base, 3).planets).toEqual([]);
  });

  it('la vida vuelve en su etapa; una civilización renace en la suya', () => {
    const { world, starId } = sunWorld();
    const rules = withLaws(base, world.laws, world.gas);
    const host = findBody(world, starId)!;
    const [first, second] = formPlanets(world, rules, host, 4);
    expect(first && second).toBeTruthy();
    const metals = stageIndex('metals', rules);
    restoreLife(world, rules, first!, host, 1);
    restoreLife(world, rules, second!, host, metals);
    const s = scenarioFromWorld(world, base.laws, { name: 'x', description: '' });
    const open = worldFromScenario(s, base, 4);
    const lives = open.planets.map((p) => p.life?.stage ?? null);
    expect(lives.filter((l) => l !== null)).toEqual([1, metals]);
    expect(open.civs).toHaveLength(1);
    expect(open.civs[0]!.stage).toBe(metals);
    expect(open.civs[0]!.name.length).toBeGreaterThan(0);
  });

  it('abrir un escenario no deja eventos: no regala logros', () => {
    const { world, starId } = sunWorld();
    const rules = withLaws(base, world.laws, world.gas);
    const host = findBody(world, starId)!;
    const [p] = formPlanets(world, rules, host, 3);
    restoreLife(world, rules, p!, host, 1);
    const open = worldFromScenario(
      scenarioFromWorld(world, base.laws, { name: 'x', description: '' }),
      base,
      2,
    );
    expect(open.pending).toEqual([]);
    expect(open.journal).toEqual([]);
  });

  it('un planeta roto en un código se rechaza', () => {
    const { world } = sunWorld();
    const s = scenarioFromWorld(world, base.laws, { name: 'x', description: '' });
    const broken = (pl: unknown) =>
      ({ ...s, bodies: [{ ...s.bodies[0]!, pl }] }) as unknown as Scenario;
    expect(scenarioProblem(broken([{ d: 1, k: 'rocky', b: [1, 2, 3, 4, 5] }]), base)).toBeNull();
    expect(scenarioProblem(broken([{ d: -1, k: 'rocky', b: [1, 2, 3, 4, 5] }]), base)).toBe(
      'Un planeta está roto',
    );
    expect(scenarioProblem(broken([{ d: 1, k: 'moon', b: [1, 2, 3, 4, 5] }]), base)).toBe(
      'Un planeta está roto',
    );
    expect(scenarioProblem(broken('x'), base)).toBe('Un planeta está roto');
  });
});
