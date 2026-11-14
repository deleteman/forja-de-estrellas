// Gas por trozos (fase 8, src/sim/chunks.ts y gasDiffuse.ts): da lo mismo que la rejilla única de
// antes, conserva la masa entre trozos, crea trozos solo donde llega gas de verdad y un trozo
// dormido solo cambia por su borde con uno despierto.
import { describe, expect, it } from 'vitest';
import { rules } from '../src/rules/config';
import { COMPOSITION_LENGTH, isMarker } from '../src/rules/groups';
import { createStar } from '../src/sim/bodies';
import {
  cellKey,
  cellX,
  cellY,
  chunkAt,
  createGas,
  rebuildDensity,
  setFlatLayer,
  type GasGrid,
} from '../src/sim/chunks';
import { addGasAt, densityAt, diffuse, flatLayer, totalGas } from '../src/sim/gas';
import { driftGas } from '../src/sim/gravity';
import { legacyDiffuse, legacyDrift, legacyGas, type LegacyGas } from './helpers/legacyGas';

const H = [1, 0, 0, 0, 0, 0, 0, 0];

/** El mismo gas en la rejilla vieja y en trozos: manchas con todas las capas, huecos vacíos. */
function twins(cols: number, rows: number, spawnDensity = 0): { old: LegacyGas; gas: GasGrid } {
  const old = legacyGas(cols, rows);
  let s = 7;
  const rnd = () => {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    return s / 0x7fffffff;
  };
  const layers = Array.from({ length: COMPOSITION_LENGTH }, () => new Float32Array(cols * rows));
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      // Manchas en la mitad izquierda y una franja abajo; el resto vacío (trozos que no existen).
      const inside = (x < cols / 2 && (x + y) % 9 < 6) || (y > rows - 6 && x > 10);
      if (!inside) continue;
      for (let g = 0; g < COMPOSITION_LENGTH; g++) layers[g]![y * cols + x] = rnd() * (g < 2 ? 1.5 : 0.05);
    }
  }
  const gas = createGas(cols, rows, { size: 32, spawnDensity, holdSteps: 0 });
  for (let g = 0; g < COMPOSITION_LENGTH; g++) {
    old.groups[g]!.set(layers[g]!);
    old.active.push(g);
    setFlatLayer(gas, g, layers[g]!);
  }
  rebuildDensity(gas);
  for (const g of old.active) {
    if (isMarker(g)) continue;
    const src = old.groups[g]!;
    for (let i = 0; i < src.length; i++) old.density[i]! += src[i]!;
  }
  return { old, gas };
}

function expectSame(old: LegacyGas, gas: GasGrid): void {
  expect(Array.from(flatLayer(gas, -1))).toEqual(Array.from(old.density));
  for (const g of old.active) {
    expect(Array.from(flatLayer(gas, g)), `capa ${g}`).toEqual(Array.from(old.groups[g]!));
  }
}

describe('claves de celda', () => {
  it('ida y vuelta, también con coordenadas negativas y lejanas', () => {
    for (const [x, y] of [
      [0, 0],
      [95, 63],
      [-1, -1],
      [-40000, 123456],
      [999999, -999999],
    ]) {
      const k = cellKey(x!, y!);
      expect([cellX(k), cellY(k)]).toEqual([x, y]);
      expect(Number.isSafeInteger(k)).toBe(true);
    }
    expect(cellKey(1, 0)).not.toBe(cellKey(0, 1));
  });
});

describe('igual que la rejilla de antes', () => {
  it('la difusión da lo mismo bit a bit (mapa que no es múltiplo del trozo)', () => {
    const { old, gas } = twins(70, 50);
    expectSame(old, gas);
    for (let i = 0; i < 40; i++) {
      legacyDiffuse(old, 0.05);
      diffuse(gas, 0.05);
    }
    expectSame(old, gas);
  });

  it('la deriva hacia los cuerpos y la difusión juntas dan lo mismo bit a bit', () => {
    const { old, gas } = twins(96, 64);
    const bodies = [
      createStar(1, { mass: 20, x: 31.5, y: 30.2 }, rules),
      createStar(2, { mass: 8, x: 12.3, y: 60.1 }, rules),
      createStar(3, { mass: 40, x: 64.7, y: 33.3 }, rules),
    ];
    const r = { ...rules, gas: { ...rules.gas, drift: 0.5 } };
    for (let i = 0; i < 30; i++) {
      legacyDrift(old, bodies, r);
      driftGas(gas, bodies, r);
      legacyDiffuse(old, rules.gas.diffusion);
      diffuse(gas, rules.gas.diffusion);
    }
    expectSame(old, gas);
  });
});

describe('trozos', () => {
  it('el gas pasa de un trozo a otro y la masa total se conserva', () => {
    const gas = createGas(96, 64);
    addGasAt(gas, cellKey(31, 10), 3, H); // último borde del trozo (0, 0)
    expect(chunkAt(gas, 1, 0)).toBeUndefined();
    const before = totalGas(gas);
    for (let i = 0; i < 300; i++) diffuse(gas, 0.1);
    expect(chunkAt(gas, 1, 0)).toBeDefined();
    expect(densityAt(gas, cellKey(32, 10))).toBeGreaterThan(0);
    expect(totalGas(gas)).toBeCloseTo(before, 4);
  });

  it('el velo que no llega a spawnDensity no crea trozos: hace de pared y no se pierde', () => {
    const gas = createGas(96, 64, { size: 32, spawnDensity: 0.5, holdSteps: 0 });
    addGasAt(gas, cellKey(31, 10), 0.2, H);
    const before = totalGas(gas);
    for (let i = 0; i < 200; i++) diffuse(gas, 0.1);
    expect(gas.chunks.size).toBe(1);
    expect(totalGas(gas)).toBeCloseTo(before, 5);
  });

  it('los bordes del mapa son pared en los trozos a medias', () => {
    const gas = createGas(40, 40);
    addGasAt(gas, cellKey(39, 39), 4, H); // esquina del mapa, en el trozo (1, 1) a medias
    const before = totalGas(gas);
    for (let i = 0; i < 200; i++) diffuse(gas, 0.1);
    expect(totalGas(gas)).toBeCloseTo(before, 4);
    // Lo que queda fuera del mapa dentro del trozo sigue vacío.
    const c = chunkAt(gas, 1, 1)!;
    expect(c.density[(39 - 32 + 1) + (39 - 32) * 32]).toBe(0);
  });

  it('un trozo dormido no cambia por dentro y su borde intercambia con el despierto', () => {
    const gas = createGas(96, 64, { size: 32, spawnDensity: 0, holdSteps: 0 });
    addGasAt(gas, cellKey(31, 10), 3, H);
    addGasAt(gas, cellKey(48, 10), 2, H); // dentro del trozo (1, 0)
    const sleeper = chunkAt(gas, 1, 0)!;
    sleeper.awake = false;
    const before = totalGas(gas);
    for (let i = 0; i < 100; i++) diffuse(gas, 0.1);
    expect(densityAt(gas, cellKey(48, 10))).toBe(2);
    expect(densityAt(gas, cellKey(32, 10))).toBeGreaterThan(0);
    expect(totalGas(gas)).toBeCloseTo(before, 4);
  });

  it('pasar a rejilla plana y volver crea solo los trozos con algo', () => {
    const gas = createGas(96, 64);
    addGasAt(gas, cellKey(5, 5), 1, H);
    addGasAt(gas, cellKey(90, 60), 2, H);
    const copy = createGas(96, 64);
    setFlatLayer(copy, 0, flatLayer(gas, 0));
    rebuildDensity(copy);
    expect(copy.chunks.size).toBe(2);
    expect(Array.from(flatLayer(copy, -1))).toEqual(Array.from(flatLayer(gas, -1)));
  });
});
