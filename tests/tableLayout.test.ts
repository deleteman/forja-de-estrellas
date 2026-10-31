import { describe, expect, it } from 'vitest';
import { tablePosition } from '../src/render/screens/tableLayout';

describe('posición en la tabla periódica', () => {
  it('cada elemento tiene una casilla propia dentro de la cuadrícula', () => {
    const seen = new Set<string>();
    for (let z = 1; z <= 118; z++) {
      const { row, col } = tablePosition(z);
      expect(row).toBeGreaterThanOrEqual(0);
      expect(row).toBeLessThanOrEqual(8);
      expect(col).toBeGreaterThanOrEqual(0);
      expect(col).toBeLessThanOrEqual(17);
      const key = `${row},${col}`;
      expect(seen.has(key), `z=${z} repite ${key}`).toBe(false);
      seen.add(key);
    }
  });

  it.each([
    [1, 0, 0],
    [2, 0, 17],
    [6, 1, 13],
    [26, 3, 7],
    [79, 5, 10],
    [57, 7, 2],
    [71, 7, 16],
    [92, 8, 5],
    [118, 6, 17],
  ])('z=%i en fila %i, columna %i', (z, row, col) => {
    expect(tablePosition(z)).toEqual({ row, col });
  });
});
