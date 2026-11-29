// Guardado por trozos (fase 8, src/save/gasSave.ts, SAVE_VERSION 15): solo se guardan los trozos
// con algo, el infinito guarda también lo de coordenadas negativas, y una partida de la versión 14
// (rejilla plana, de la fase 6) carga sin cambios en las estrellas ni en el gas.
import { describe, expect, it } from 'vitest';
import { AchievementTracker } from '../src/achievements/tracker';
import { rules } from '../src/rules/config';
import { infiniteSizeIndex, withLaws } from '../src/rules/laws';
import { floatsToBase64 } from '../src/save/gasSave';
import { SAVE_VERSION, deserialize, serialize } from '../src/save/serialize';
import { cellKey, cellX, cellY } from '../src/sim/chunks';
import { addGasAt, densityAt, flatLayer, groupAt, totalGas } from '../src/sim/gas';
import { addStar, createWorld, step, type World } from '../src/sim/world';

const tracker = () => new AchievementTracker([], { count: () => 0, state: () => 0 }).toState();
const MIX = [0.7, 0.2, 0.02, 0.05, 0.01, 0.01, 0.005, 0.005, 0, 0, 0];

function world(r = rules): World {
  const w = createWorld(r, 7);
  for (let k = 0; k < 40; k++) addGasAt(w.gas, cellKey((k * 7) % 90, (k * 5) % 60), 1 + k / 10, MIX);
  addStar(w, { mass: 1, x: 20, y: 20 }, r);
  addStar(w, { mass: 8, x: 60, y: 40 }, r);
  w.seeds[cellKey(30, 20)] = [79];
  for (let i = 0; i < 30; i++) step(w, r);
  return w;
}

/** Lo que guardaba la versión 14: capas planas de cols × rows y semillas con y × cols + x. */
function asVersion14(w: World, mapSizeOld: number): string {
  const data = JSON.parse(serialize(w, tracker(), 0));
  const { cols } = w.gas;
  const layers: Record<string, string> = {};
  for (const g of w.gas.active) layers[g] = floatsToBase64(flatLayer(w.gas, g));
  const seeds: Record<number, number[]> = {};
  for (const [k, zs] of Object.entries(w.seeds)) {
    seeds[cellY(Number(k)) * cols + cellX(Number(k))] = zs;
  }
  data.version = 14;
  delete data.world.gas;
  data.world.layers = layers;
  data.world.seeds = seeds;
  data.world.laws.mapSize = mapSizeOld;
  return JSON.stringify(data);
}

describe('guardado por trozos', () => {
  it('versión 15: solo los trozos con algo', () => {
    expect(SAVE_VERSION).toBeGreaterThanOrEqual(15);
    const w = world();
    const data = JSON.parse(serialize(w, tracker(), 0));
    expect(data.world.layers).toBeUndefined();
    expect(data.world.gas.chunks.length).toBeGreaterThan(0);
    expect(data.world.gas.chunks.length).toBeLessThanOrEqual(w.gas.chunks.size);
  });

  it('ida y vuelta bit a bit, y sigue simulando igual', () => {
    const a = world();
    const b = deserialize(serialize(a, tracker(), 0), rules)!.world;
    expect(Array.from(flatLayer(b.gas, -1))).toEqual(Array.from(flatLayer(a.gas, -1)));
    expect(b.seeds).toEqual(a.seeds);
    for (let i = 0; i < 20; i++) {
      step(a, rules);
      step(b, rules);
    }
    expect(b.bodies).toEqual(a.bodies);
    expect(totalGas(b.gas)).toBe(totalGas(a.gas));
  });

  it('el infinito se guarda como infinito, con el gas de lejos y en negativo', () => {
    const r = withLaws(rules, { ...rules.laws, mapSize: infiniteSizeIndex(rules) });
    const a = createWorld(r, 3);
    addGasAt(a.gas, cellKey(-700, -40), 2, MIX);
    addGasAt(a.gas, cellKey(5000, 900), 1, MIX);
    addStar(a, { mass: 1, x: -650, y: -30 }, r);
    const b = deserialize(serialize(a, tracker(), 0), rules)!.world;
    expect(b.gas.infinite).toBe(true);
    expect(groupAt(b.gas, 1, cellKey(-700, -40))).toBe(groupAt(a.gas, 1, cellKey(-700, -40)));
    expect(densityAt(b.gas, cellKey(-700, -40))).toBeCloseTo(2, 5);
    expect(groupAt(b.gas, 0, cellKey(5000, 900))).toBe(groupAt(a.gas, 0, cellKey(5000, 900)));
    expect(b.bodies[0]!.x).toBe(-650);
  });
});

describe('migración desde la versión 14 (rejilla plana)', () => {
  it('una partida de la fase 6 carga sin cambios en las estrellas ni en el gas', () => {
    const a = world();
    const b = deserialize(asVersion14(a, 1), rules)!.world;
    expect(b.bodies).toEqual(a.bodies);
    for (let g = -1; g < 11; g++) {
      expect(Array.from(flatLayer(b.gas, g)), `capa ${g}`).toEqual(Array.from(flatLayer(a.gas, g)));
    }
    expect(b.seeds).toEqual(a.seeds);
    // 96 × 64 era el 1 de la lista vieja; ahora es el 0 (el normal).
    expect(b.laws.mapSize).toBe(0);
  });

  it('la ley de tamaño pasa a la lista nueva, y 64 × 48 sigue cargando', () => {
    const big = world(withLaws(rules, { ...rules.laws, mapSize: 1 }));
    expect([big.gas.cols, big.gas.rows]).toEqual([128, 96]);
    expect(deserialize(asVersion14(big, 2), rules)!.world.laws.mapSize).toBe(1);
    const old = createWorld(rules, 1, { cols: 64, rows: 48 });
    addGasAt(old.gas, cellKey(63, 47), 1, MIX);
    const back = deserialize(asVersion14(old, 0), rules)!.world;
    expect([back.gas.cols, back.gas.rows]).toEqual([64, 48]);
    expect(back.laws.mapSize).toBe(0);
    expect(groupAt(back.gas, 0, cellKey(63, 47))).toBe(groupAt(old.gas, 0, cellKey(63, 47)));
    expect(densityAt(back.gas, cellKey(63, 47))).toBeCloseTo(1, 5);
  });
});
