import { describe, expect, it } from 'vitest';
import { rules } from '../src/rules/config';
import { AchievementTracker } from '../src/achievements/tracker';
import { SAVE_VERSION, deserialize, serialize } from '../src/save/serialize';
import { addComposition, addGasAt, cellKey, flatLayer, groupAt } from '../src/sim/gas';
import { addStar, createWorld, step, totalMass } from '../src/sim/world';
import { LINEAGE } from '../src/rules/groups';

/** La celda 1000 de la rejilla de antes (96 columnas). */
const LINEAGE_CELL = cellKey(1000 % 96, Math.floor(1000 / 96));

function sampleWorld() {
  const world = createWorld(rules, 42);
  const cols = world.gas.cols;
  for (let i = 0; i < 300; i += 3) {
    addGasAt(world.gas, cellKey(i % cols, Math.floor(i / cols)), 1.5, rules.gas.primordial);
  }
  addGasAt(world.gas, LINEAGE_CELL, 2, [0.7, 0.2, 0, 0.1, 0, 0, 0, 0]);
  const lineage = new Array<number>(LINEAGE + 1).fill(0);
  lineage[LINEAGE] = 0.5;
  addComposition(world.gas, LINEAGE_CELL, lineage);
  addStar(world, { mass: 1, x: 10, y: 10, name: 'Zorlak' }, rules);
  addStar(world, { mass: 1.4, x: 50, y: 30, phase: 'neutron_star' }, rules);
  world.discovered[79] = { year: 5, factory: 'kilonova', names: ['A', 'B'] };
  for (let i = 0; i < 10; i++) step(world, rules);
  return world;
}

const emptyTracker = () => new AchievementTracker([], { count: () => 0, state: () => 0 }).toState();

describe('guardar y cargar la partida', () => {
  it('ida y vuelta: el mundo cargado es igual al guardado', () => {
    const world = sampleWorld();
    const text = serialize(world, emptyTracker(), 2, 123);
    const loaded = deserialize(text, rules)!;
    expect(loaded).not.toBeNull();
    expect(loaded.speedIndex).toBe(2);
    expect(loaded.savedAt).toBe(123);
    const w = loaded.world;
    expect(w.year).toBe(world.year);
    expect(w.bodies).toEqual(world.bodies);
    expect(w.discovered).toEqual(world.discovered);
    expect(w.nextId).toBe(world.nextId);
    expect(w.rng.seed).toBe(world.rng.seed);
    expect(Array.from(flatLayer(w.gas, -1))).toEqual(Array.from(flatLayer(world.gas, -1)));
    expect(groupAt(w.gas, LINEAGE, LINEAGE_CELL)).toBeCloseTo(
      groupAt(world.gas, LINEAGE, LINEAGE_CELL),
      6,
    );
    expect(groupAt(w.gas, LINEAGE, LINEAGE_CELL)).toBeGreaterThan(0);
    expect(totalMass(w, rules)).toBeCloseTo(totalMass(world, rules), 6);
  });

  it('una partida cargada sigue simulando igual que la original', () => {
    const a = sampleWorld();
    const b = deserialize(serialize(a, emptyTracker(), 0), rules)!.world;
    for (let i = 0; i < 20; i++) {
      step(a, rules);
      step(b, rules);
    }
    expect(b.bodies.map((x) => [x.x, x.y])).toEqual(a.bodies.map((x) => [x.x, x.y]));
  });

  it('lleva el número de versión del formato', () => {
    const data = JSON.parse(serialize(sampleWorld(), emptyTracker(), 0));
    expect(data.version).toBe(SAVE_VERSION);
  });

  it('un texto roto o de una versión futura no carga (y no lanza excepción)', () => {
    expect(deserialize('esto no es json', rules)).toBeNull();
    expect(deserialize('{"version": 999}', rules)).toBeNull();
    expect(deserialize('{"version": 1, "world": null}', rules)).toBeNull();
    expect(deserialize('', rules)).toBeNull();
  });

  it('una partida de otro tamaño de mapa no carga', () => {
    const data = JSON.parse(serialize(sampleWorld(), emptyTracker(), 0));
    data.world.cols = 64;
    expect(deserialize(JSON.stringify(data), rules)).toBeNull();
  });
});
