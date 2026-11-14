import { describe, expect, it } from 'vitest';
import {
  addGasAt,
  cellKey,
  createGas,
  densityAt,
  groupAt,
  diffuse,
  metallicity,
  moveFraction,
  takeFraction,
  totalGas,
  emptyComposition,
} from '../src/sim/gas';

const H = [1, 0, 0, 0, 0, 0, 0, 0];
/** Celda (x, y) de un mapa de `cols` columnas, desde el índice de la rejilla de antes. */
const at = (i: number, cols = 4) => cellKey(i % cols, Math.floor(i / cols));

describe('rejilla de gas', () => {
  it('añadir gas respeta el tope de densidad', () => {
    const gas = createGas(4, 4);
    expect(addGasAt(gas, at(0), 3, H, 4)).toBeCloseTo(3);
    expect(addGasAt(gas, at(0), 3, H, 4)).toBeCloseTo(1);
    expect(densityAt(gas, at(0))).toBeCloseTo(4);
  });

  it('la densidad es la suma de los grupos', () => {
    const gas = createGas(4, 4);
    addGasAt(gas, at(5), 2, [0.75, 0.25, 0, 0, 0, 0, 0, 0]);
    expect(groupAt(gas, 0, at(5))).toBeCloseTo(1.5);
    expect(groupAt(gas, 1, at(5))).toBeCloseTo(0.5);
    expect(densityAt(gas, at(5))).toBeCloseTo(2);
  });

  it('quitar una fracción la guarda en la composición', () => {
    const gas = createGas(4, 4);
    addGasAt(gas, at(0), 2, H);
    const comp = emptyComposition();
    expect(takeFraction(gas, at(0), 0.25, comp)).toBeCloseTo(0.5);
    expect(comp[0]).toBeCloseTo(0.5);
    expect(densityAt(gas, at(0))).toBeCloseTo(1.5);
  });

  it('la difusión conserva la masa y reparte el gas', () => {
    const gas = createGas(10, 8);
    addGasAt(gas, at(3 * 10 + 4, 10), 4, [0.75, 0.25, 0, 0, 0, 0, 0, 0]);
    addGasAt(gas, at(0), 1, H); // esquina
    const before = totalGas(gas);
    for (let i = 0; i < 200; i++) diffuse(gas, 0.1);
    expect(totalGas(gas)).toBeCloseTo(before, 3);
    expect(densityAt(gas, at(3 * 10 + 4, 10))).toBeLessThan(4);
    expect(densityAt(gas, at(3 * 10 + 5, 10))).toBeGreaterThan(0);
  });

  it('mover gas entre celdas conserva la masa', () => {
    const gas = createGas(4, 4);
    addGasAt(gas, at(0), 2, H);
    moveFraction(gas, at(0), at(1), 0.5);
    expect(densityAt(gas, at(0))).toBeCloseTo(1);
    expect(densityAt(gas, at(1))).toBeCloseTo(1);
    expect(groupAt(gas, 0, at(1))).toBeCloseTo(1);
  });

  it('la metalicidad es lo que no es hidrógeno ni helio', () => {
    const gas = createGas(2, 2);
    addGasAt(gas, at(0), 1, [0.7, 0.2, 0, 0.1, 0, 0, 0, 0]);
    expect(metallicity(gas, at(0, 2))).toBeCloseTo(0.1);
    expect(metallicity(gas, at(1, 2))).toBe(0);
  });
});
