import { describe, expect, it } from 'vitest';
import { rules } from '../src/rules/config';
import { ELEMENTS, groupForZ } from '../src/rules/elements';
import {
  ejectaComposition,
  elementsForFactory,
  factory,
  generationFromComposition,
} from '../src/rules/nucleosynthesis';
import { LINEAGE } from '../src/rules/groups';
import { createWorld } from '../src/sim/world';
import { discoverFromFactory, depositEjecta } from '../src/sim/ejecta';
import { cellKey, totalGas, metallicity } from '../src/sim/gas';

const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const lit = (id: string) => elementsForFactory(factory(rules, id), ELEMENTS);

describe('cada fábrica ilumina exactamente sus elementos', () => {
  it('nebulosa planetaria: C, N, O, F más Sr, Ba y Pb (proceso lento)', () => {
    expect(lit('planetary_nebula')).toEqual([6, 7, 8, 9, 38, 56, 82]);
  });

  it('supernova de colapso: del neón al estaño menos Sr y Tc', () => {
    const expected = range(10, 50).filter((z) => z !== 38 && z !== 43);
    expect(lit('supernova')).toEqual(expected);
  });

  it('supernova Ia: titanio, vanadio, cromo, manganeso, hierro y níquel', () => {
    expect(lit('supernova_ia')).toEqual([22, 23, 24, 25, 26, 28]);
  });

  it('kilonova: del antimonio al uranio menos los de otras fábricas', () => {
    const others = [56, 61, 82, 84, 85, 86, 87, 88, 89, 91];
    expect(lit('kilonova')).toEqual(range(51, 92).filter((z) => !others.includes(z)));
    expect(lit('kilonova')).toContain(79);
    expect(lit('kilonova_weak')).toEqual(lit('kilonova'));
  });

  it('el desgarro y el colapso directo no fabrican nada', () => {
    expect(lit('tidal_disruption')).toEqual([]);
    expect(lit('direct_collapse')).toEqual([]);
  });

  it('el hidrógeno y el helio están desde el principio', () => {
    const world = createWorld(rules);
    expect(Object.keys(world.discovered).map(Number)).toEqual([1, 2]);
  });
});

describe('descubrir elementos', () => {
  it('emite element_discovered solo para los nuevos y guarda quién los forjó', () => {
    const world = createWorld(rules);
    world.year = 2_300_000_000;
    const first = discoverFromFactory(world, rules, 'kilonova', ['Zorlak', 'Pepinus']);
    expect(first).toContain(79);
    expect(world.discovered[79]).toEqual({
      year: 2_300_000_000,
      factory: 'kilonova',
      names: ['Zorlak', 'Pepinus'],
    });
    expect(world.pending.filter((e) => e.type === 'element_discovered')).toHaveLength(first.length);
    expect(discoverFromFactory(world, rules, 'kilonova', ['Otra'])).toEqual([]);
    expect(world.discovered[79]!.names).toEqual(['Zorlak', 'Pepinus']);
  });
});

describe('gas expulsado', () => {
  it('convierte hidrógeno en metales sin cambiar la masa total', () => {
    const comp = ejectaComposition([75, 25, 0, 0, 0, 0, 0, 0, 0], 10, { ne_fe: 0.1, cno: 0.05 }, 1);
    const mass = comp.slice(0, 8).reduce((a, b) => a + b, 0);
    expect(mass).toBeCloseTo(10, 9);
    expect(comp[4]).toBeCloseTo(1, 9);
    expect(comp[3]).toBeCloseTo(0.5, 9);
    expect(comp[LINEAGE]).toBe(0);
  });

  it('una estrella de segunda generación marca su gas con el linaje', () => {
    const comp = ejectaComposition([75, 25, 0, 0, 0, 0, 0, 0, 0], 10, {}, 2);
    expect(comp[LINEAGE]).toBe(10);
  });

  it('el gas expulsado se reparte alrededor, conserva la masa y es rico en metales', () => {
    const world = createWorld(rules);
    depositEjecta(world, rules, {
      factory: 'supernova',
      x: 40,
      y: 30,
      mass: 8,
      composition: [75, 25, 0, 0, 0, 0, 0, 0, 0],
      generation: 1,
      names: ['X'],
    });
    expect(totalGas(world.gas) * rules.gas.gasToSolar).toBeCloseTo(8, 3);
    expect(metallicity(world.gas, cellKey(40, 30))).toBeGreaterThan(0.05);
  });
});

describe('generaciones', () => {
  it('gas primordial → 1, con metales → 2, con restos de una de segunda → 3', () => {
    expect(generationFromComposition([75, 25, 0, 0, 0, 0, 0, 0, 0])).toBe(1);
    expect(generationFromComposition([74, 25, 0, 1, 0, 0, 0, 0, 0])).toBe(2);
    expect(generationFromComposition([74, 25, 0, 1, 0, 0, 0, 0, 5])).toBe(3);
  });
});

describe('grupo de cada elemento', () => {
  it.each([
    [1, 0],
    [2, 1],
    [3, 2],
    [6, 3],
    [26, 4],
    [29, 5],
    [79, 6],
    [118, 7],
  ])('z=%i → grupo %i', (z, g) => {
    expect(groupForZ(z)).toBe(g);
  });
});
