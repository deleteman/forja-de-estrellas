// Tamaño de los agujeros negros: una sola curva (rules/blackHoles.ts) para el disco, la lente y el
// supermasivo; crece siempre con la masa y el supermasivo es el más grande.
import { describe, expect, it } from 'vitest';
import { holeRadiusCells, lensRadiusCells } from '../src/rules/blackHoles';
import { rules } from '../src/rules/config';
import { lensRadiusCells as pixiLens } from '../src/render/pixi/region/shaderFx';
import { bodyRadius, type Body } from '../src/sim/bodies';

const size = rules.remnants.blackHoleSize;
const hole = (mass: number, supermassive = false) =>
  ({ phase: 'black_hole', mass, supermassive }) as Body;

describe('tamaño de los agujeros negros', () => {
  it('crece con cualquier masa, del más pequeño al supermasivo', () => {
    const masses = [3, 5, 10, 16, 30, 100, 1e3, 1e4, 1e5, 1e6, rules.supermassive.mass];
    for (let i = 1; i < masses.length; i++) {
      expect(holeRadiusCells(masses[i]!, rules)).toBeGreaterThan(
        holeRadiusCells(masses[i - 1]!, rules),
      );
    }
  });

  it('va de minCells (en neutronToBlackHole soles) a maxCells (en la masa del supermasivo)', () => {
    expect(holeRadiusCells(rules.remnants.neutronToBlackHole, rules)).toBeCloseTo(size.minCells);
    expect(holeRadiusCells(rules.supermassive.mass, rules)).toBeCloseTo(size.maxCells);
    expect(holeRadiusCells(1, rules)).toBe(size.minCells);
    expect(holeRadiusCells(1e9, rules)).toBe(size.maxCells);
  });

  it('el supermasivo es el más grande y se dibuja con la misma curva', () => {
    const sm = bodyRadius(hole(rules.supermassive.mass, true), rules);
    expect(sm).toBe(size.maxCells);
    expect(sm).toBeGreaterThan(bodyRadius(hole(100), rules));
    expect(sm).toBeGreaterThan(bodyRadius(hole(1e5), rules));
  });

  it('el disco es holeRadiusCells y la lente sale de la misma función', () => {
    for (const m of [3, 10, 100, 1e4, rules.supermassive.mass]) {
      expect(bodyRadius(hole(m), rules)).toBe(holeRadiusCells(m, rules));
      expect(lensRadiusCells(m, rules)).toBeCloseTo(holeRadiusCells(m, rules) * size.lensScale);
      expect(pixiLens(m, rules)).toBe(lensRadiusCells(m, rules));
    }
  });

  it('tras un choque de agujeros, el nuevo se ve más grande que los dos de antes', () => {
    const [a, b] = [10, 25];
    const merged = (a + b) * (1 - rules.collisions.blackHoleMergeLoss);
    expect(holeRadiusCells(merged, rules)).toBeGreaterThan(holeRadiusCells(Math.max(a, b), rules));
  });
});
