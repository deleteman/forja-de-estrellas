// Escena de prueba de los linajes (?bench=lineage, render/perf/lineageScene.ts): hace notables a
// gente de la capital con rasgos que empujan a su civilización, solo a quien dejará algún rasgo a
// su hija, y arranca el reloj poco antes de que muera la primera.
import { describe, expect, it } from 'vitest';
import { rules } from '../src/rules/config';
import { deathYear } from '../src/rules/lifespan';
import { settlementLayout, type SettlementInput } from '../src/rules/settlementLayout';
import { traitOf } from '../src/rules/traits';
import {
  LINEAGE_FOUNDERS,
  leanTarget,
  pushingTraits,
  seedLineages,
} from '../src/render/perf/lineageScene';
import type { Civ } from '../src/sim/civ';
import { Crowd } from '../src/sim/people/crowd';
import { lineageOf } from '../src/sim/people/lineage';
import { updateLineages } from '../src/sim/people/lineageUpdate';
import { createWorld, drainEvents } from '../src/sim/world';

const people = rules.surface.people;
const stages = rules.life.stages.map((s) => s.id);
const COLS = 40;
const TILE = 10 * COLS + 20;

function crowd(year: number): Crowd {
  const tiles: number[] = [];
  for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) tiles.push(TILE + dj * COLS + di);
  const input: SettlementInput = {
    tile: TILE,
    tiles,
    cols: COLS,
    rows: 20,
    isLand: () => true,
    stage: 'metals',
    stageIds: stages,
    rel: stages.slice(stages.indexOf(rules.life.civFrom)).indexOf('metals'),
    race: 'human',
    seed: 99,
    planetId: 5,
  };
  const c = new Crowd({
    plan: settlementLayout(input, rules.surface.settlement),
    seed: 99,
    planetId: 5,
    race: 'human',
    stage: 'metals',
    people,
    hop: rules.surface.hop,
    civId: 3,
    year,
  });
  c.setActive(12);
  return c;
}

function scene(personality: string) {
  const world = createWorld(rules, 1);
  world.year = 5000;
  world.civs.push({ id: 3, name: 'Prueba', personality, homeId: 5 } as unknown as Civ);
  return { world, c: crowd(world.year) };
}

describe('escena de linajes', () => {
  it('empuja hacia otra personalidad con dos rasgos que la empujan', () => {
    expect(leanTarget('peaceful')).toBe('expansive');
    expect(leanTarget('expansive')).toBe('scientific');
    const traits = pushingTraits('expansive');
    expect(traits).toHaveLength(2);
    for (const t of traits) expect(traitOf(t)?.personality?.expansive ?? 0).toBeGreaterThan(0);
  });

  it('hace notables a quien dejará linaje y arranca antes de la primera muerte', () => {
    const { world, c } = scene('peaceful');
    const seeded = seedLineages(world, c, rules, 3)!;
    expect(seeded.founders.length).toBeGreaterThan(0);
    expect(seeded.founders.length).toBeLessThanOrEqual(LINEAGE_FOUNDERS);
    expect(world.notables).toHaveLength(seeded.founders.length);
    for (const n of world.notables) {
      expect(n.life).toBeDefined();
      expect(n.civId).toBe(3);
      expect(c.people[n.index]!.notable).toBe(true);
      // Su hija hereda algo.
      expect(lineageOf(world.notables, n, n.gen + 1, 0, people.lineage)).not.toBeNull();
    }
    const first = Math.min(...world.notables.map((n) => deathYear(n.life!, n.gen)));
    expect(seeded.year).toBe(Math.floor(first - 3));
  });

  it('al llegar la primera muerte va al diario con su linaje y la civilización tira', () => {
    const { world, c } = scene('peaceful');
    const seeded = seedLineages(world, c, rules, 3)!;
    updateLineages(world, rules, seeded.year);
    const civ = world.civs[0]!;
    expect(civ.leanTop).toBe('expansive');
    drainEvents(world);
    updateLineages(world, rules, seeded.year + 4);
    const died = drainEvents(world).filter((e) => e.type === 'notable_died');
    expect(died.length).toBeGreaterThan(0);
    expect(died[0]).toMatchObject({ heirs: true });
  });
});
