// Panspermia (extra de la fase 4): la vida viaja de un planeta a otro, sola o con un cometa.
import { describe, expect, it } from 'vitest';
import achievementsJson from '../data/achievements.json';
import { AchievementTracker, type AchievementDef } from '../src/achievements/tracker';
import { rules } from '../src/rules/config';
import { stableDistance } from '../src/render/ranges';
import type { Rules } from '../src/rules/config';
import { COMPOSITION_LENGTH } from '../src/rules/groups';
import type { Body } from '../src/sim/bodies';
import type { SimEvent } from '../src/sim/events';
import { startLife, updateLife } from '../src/sim/life';
import { couldHostLife, spreadLife } from '../src/sim/panspermia';
import { cometHit, formPlanets, reclassify, type Planet } from '../src/sim/planets';
import { addStar, createWorld, drainEvents, type World } from '../src/sim/world';

const CHNOPS = [1, 6, 7, 8, 15, 16];

function withPan(change: (p: Rules['life']['panspermia']) => void): Rules {
  const r = structuredClone(rules);
  change(r.life.panspermia);
  return r;
}

function star(world: World, x = 40): Body {
  const composition = new Array<number>(COMPOSITION_LENGTH).fill(0);
  composition[0] = 70;
  return addStar(world, { mass: 1, x, y: 30, composition }, rules);
}

/** Planeta templado a `distance` UA; con agua o seco. */
function planet(world: World, host: Body, distance = 1, water = 0.3): Planet {
  const p = formPlanets(world, rules, host, 1)[0]!;
  p.cls = 'rocky';
  p.distance = distance;
  p.bars = { iron: 0.2, rock: 0.7 - water, water, gases: 0.05, carbon: 0.05 };
  p.elements = [...CHNOPS];
  reclassify(world, rules, p, host);
  drainEvents(world);
  return p;
}

const started = (events: SimEvent[]) => events.filter((e) => e.type === 'life_started');

describe('panspermia natural', () => {
  it('rules.json: probabilidades entre 0 y 1, y llega más allá de la gravedad entre estrellas', () => {
    const pan = rules.life.panspermia;
    expect(pan.chancePerMy).toBeGreaterThan(0);
    expect(pan.chancePerMy).toBeLessThanOrEqual(1);
    expect(pan.cometChance).toBeGreaterThan(0);
    expect(pan.cometChance).toBeLessThanOrEqual(1);
    // Dos estrellas sueltas más cerca que esto caen una sobre otra: tiene que llegar más lejos.
    expect(pan.reachCells).toBeGreaterThan(stableDistance(rules));
  });

  it('un planeta con vida siembra al habitable más cercano (con la probabilidad al máximo)', () => {
    const world = createWorld(rules, 1);
    const a = star(world, 40);
    const from = planet(world, a, 1);
    const near = planet(world, star(world, 44), 1);
    planet(world, star(world, 45), 1);
    startLife(world, from, a);
    drainEvents(world);
    spreadLife(
      world,
      withPan((p) => (p.chancePerMy = 1)),
      1e6,
    );
    const e = started(drainEvents(world));
    expect(e[0]).toMatchObject({ id: near.id, origin: 'panspermia', fromId: from.id });
  });

  it('no llega más allá de reachCells ni a planetas que no pueden tener vida', () => {
    const world = createWorld(rules, 1);
    const a = star(world, 40);
    const from = planet(world, a, 1);
    // Con alcance 6, la estrella a 7 celdas queda fuera.
    planet(world, star(world, 47), 1);
    planet(world, a, 1.1, 0);
    startLife(world, from, a);
    drainEvents(world);
    spreadLife(
      world,
      withPan((p) => {
        p.chancePerMy = 1;
        p.reachCells = 6;
      }),
      1e6,
    );
    expect(started(drainEvents(world))).toEqual([]);
  });

  it('con la probabilidad a 0 no pasa nunca', () => {
    const world = createWorld(rules, 1);
    const a = star(world, 40);
    const from = planet(world, a, 1);
    const near = planet(world, a, 1.05);
    startLife(world, from, a);
    const r = withPan((p) => (p.chancePerMy = 0));
    for (let i = 0; i < 100; i++) {
      world.year += 1e7;
      updateLife(world, r, 1e7);
    }
    expect(near.life?.origin).not.toBe('panspermia');
  });

  it('couldHostLife: no si ya tiene vida o no tiene agua', () => {
    const world = createWorld(rules, 1);
    const a = star(world);
    const good = planet(world, a, 1);
    const dry = planet(world, a, 1.05, 0);
    expect(couldHostLife(world, rules, good, a)).toBe(true);
    expect(couldHostLife(world, rules, dry, a)).toBe(false);
    startLife(world, good, a);
    expect(couldHostLife(world, rules, good, a)).toBe(false);
  });
});

describe('panspermia con cometa', () => {
  it('un cometa a un planeta de un sistema con vida puede llevarla (al 100 %)', () => {
    const world = createWorld(rules, 1);
    const a = star(world);
    const alive = planet(world, a, 1);
    const target = planet(world, a, 1.05, 0.08);
    startLife(world, alive, a);
    drainEvents(world);
    const r = withPan((p) => {
      p.cometChance = 1;
      p.chancePerMy = 0;
    });
    cometHit(world, r, target);
    world.year += 1e4;
    updateLife(world, r, 1e4);
    expect(target.life).toMatchObject({ origin: 'panspermia' });
    const events = drainEvents(world);
    expect(started(events)[0]).toMatchObject({ fromId: alive.id });
    const t = new AchievementTracker(achievementsJson as AchievementDef[], {
      count: () => 0,
      state: () => 0,
    });
    for (const e of events) t.onEvent(e);
    expect(t.unlockedList.map((u) => u.def.id)).toContain('panspermia');
  });

  it('sin vida en el sistema, el cometa solo trae agua', () => {
    const world = createWorld(rules, 1);
    const a = star(world);
    const target = planet(world, a, 1, 0.08);
    const r = withPan((p) => (p.cometChance = 1));
    cometHit(world, r, target);
    world.year += 1e4;
    updateLife(world, r, 1e4);
    expect(target.life).toBeNull();
  });
});
