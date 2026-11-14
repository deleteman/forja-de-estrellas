// Pincel alejado (fase 8, decisión del diseñador): por debajo de zoom 1 el pincel crece como 1/zoom
// (con tope `powers.maxZoomedBrush`), así una pasada del dedo deja la misma densidad que de cerca.
import { describe, expect, it } from 'vitest';
import { zoomedBrushRadius } from '../src/gamePowers';
import { paint } from '../src/input/powers/brush';
import type { PowerEnv } from '../src/input/powers/types';
import { rules } from '../src/rules/config';
import { CELL_PX } from '../src/rules/stars';
import { cellKey, densityAt } from '../src/sim/gas';
import { createWorld } from '../src/sim/world';

const max = rules.powers.maxZoomedBrush;

describe('radio del pincel según el zoom', () => {
  it('de cerca, el elegido; alejado, crece como 1/zoom hasta el tope', () => {
    expect(zoomedBrushRadius(2, 1, max)).toBe(2);
    expect(zoomedBrushRadius(2, 6, max)).toBe(2);
    expect(zoomedBrushRadius(2, 0.5, max)).toBe(4);
    expect(zoomedBrushRadius(4, 0.25, max)).toBe(16);
    expect(zoomedBrushRadius(4, 1 / 32, max)).toBe(max);
    expect(zoomedBrushRadius(max + 5, 0.1, max)).toBe(max + 5);
  });

  it('la misma pasada del dedo deja la misma densidad de cerca y alejado', () => {
    /** Un trazo horizontal a 300 px/s durante 1 s, a 60 fotogramas. Densidad en su centro. */
    const stroke = (zoom: number): number => {
      const world = createWorld({ ...rules, laws: { ...rules.laws, mapSize: 2 } }, 1);
      const env = { world, rules } as unknown as PowerEnv;
      const radius = zoomedBrushRadius(2, zoom, max);
      const cellsPerSec = 300 / (CELL_PX * zoom);
      const x0 = 256 - cellsPerSec / 2;
      for (let f = 0; f < 60; f++) paint(env, x0 + (cellsPerSec * f) / 60, 256, radius, 1 / 60);
      return densityAt(world.gas, cellKey(256, 256));
    };
    const near = stroke(1);
    const far = stroke(0.5);
    expect(near).toBeGreaterThan(0);
    expect(far / near).toBeGreaterThan(0.8);
    expect(far / near).toBeLessThan(1.25);
    // Sin crecer, alejado quedaría mucho más fino (lo que vio el diseñador).
    const world = createWorld({ ...rules, laws: { ...rules.laws, mapSize: 2 } }, 1);
    const env = { world, rules } as unknown as PowerEnv;
    const cellsPerSec = 300 / (CELL_PX * 0.5);
    for (let f = 0; f < 60; f++) paint(env, 256 - cellsPerSec / 2 + (cellsPerSec * f) / 60, 256, 2, 1 / 60);
    expect(densityAt(world.gas, cellKey(256, 256)) / near).toBeLessThan(0.7);
  });
});
