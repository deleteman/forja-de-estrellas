import { describe, expect, it } from 'vitest';
import {
  addGasAt,
  createGas,
  diffuse,
  metallicity,
  moveFraction,
  takeFraction,
  totalGas,
  emptyComposition,
} from '../src/sim/gas';

const H = [1, 0, 0, 0, 0, 0, 0, 0];

describe('rejilla de gas', () => {
  it('añadir gas respeta el tope de densidad', () => {
    const gas = createGas(4, 4);
    expect(addGasAt(gas, 0, 3, H, 4)).toBeCloseTo(3);
    expect(addGasAt(gas, 0, 3, H, 4)).toBeCloseTo(1);
    expect(gas.density[0]).toBeCloseTo(4);
  });

  it('la densidad es la suma de los grupos', () => {
    const gas = createGas(4, 4);
    addGasAt(gas, 5, 2, [0.75, 0.25, 0, 0, 0, 0, 0, 0]);
    expect(gas.groups[0]![5]).toBeCloseTo(1.5);
    expect(gas.groups[1]![5]).toBeCloseTo(0.5);
    expect(gas.density[5]).toBeCloseTo(2);
  });

  it('quitar una fracción la guarda en la composición', () => {
    const gas = createGas(4, 4);
    addGasAt(gas, 0, 2, H);
    const comp = emptyComposition();
    expect(takeFraction(gas, 0, 0.25, comp)).toBeCloseTo(0.5);
    expect(comp[0]).toBeCloseTo(0.5);
    expect(gas.density[0]).toBeCloseTo(1.5);
  });

  it('la difusión conserva la masa y reparte el gas', () => {
    const gas = createGas(10, 8);
    addGasAt(gas, 3 * 10 + 4, 4, [0.75, 0.25, 0, 0, 0, 0, 0, 0]);
    addGasAt(gas, 0, 1, H); // esquina
    const before = totalGas(gas);
    for (let i = 0; i < 200; i++) diffuse(gas, 0.1);
    expect(totalGas(gas)).toBeCloseTo(before, 3);
    expect(gas.density[3 * 10 + 4]!).toBeLessThan(4);
    expect(gas.density[3 * 10 + 5]!).toBeGreaterThan(0);
  });

  it('mover gas entre celdas conserva la masa', () => {
    const gas = createGas(4, 4);
    addGasAt(gas, 0, 2, H);
    moveFraction(gas, 0, 1, 0.5);
    expect(gas.density[0]).toBeCloseTo(1);
    expect(gas.density[1]).toBeCloseTo(1);
    expect(gas.groups[0]![1]).toBeCloseTo(1);
  });

  it('la metalicidad es lo que no es hidrógeno ni helio', () => {
    const gas = createGas(2, 2);
    addGasAt(gas, 0, 1, [0.7, 0.2, 0, 0.1, 0, 0, 0, 0]);
    expect(metallicity(gas, 0)).toBeCloseTo(0.1);
    expect(metallicity(gas, 1)).toBe(0);
  });
});
