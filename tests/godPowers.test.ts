import { describe, expect, it } from 'vitest';
import { rules } from '../src/rules/config';
import { addGasAt, cellKey, forEachInCircle, groupAt, metallicity } from '../src/sim/gas';
import {
  attract,
  forceIgnite,
  placeBlackHole,
  provokeSupernova,
  seedElement,
} from '../src/sim/godPowers';
import { addStar, createWorld, drainEvents, totalMass } from '../src/sim/world';

describe('Encender a la fuerza', () => {
  it('convierte una enana marrón en enana roja gastando el doble de gas', () => {
    const world = createWorld(rules);
    forEachInCircle(world.gas, 30, 30, 6, (i) => addGasAt(world.gas, i, 2, rules.gas.primordial));
    const bd = addStar(world, { mass: 0.05, x: 30, y: 30 }, rules);
    const before = totalMass(world, rules);
    expect(forceIgnite(world, rules, bd)).toBe('ok');
    expect(bd.phase).toBe('main_sequence');
    expect(bd.type).toBe('red_dwarf');
    expect(bd.mass).toBeCloseTo(0.05 + 0.03 * rules.powers.igniteCost, 6);
    expect(totalMass(world, rules)).toBeCloseTo(before, 4);
    expect(drainEvents(world)[0]).toMatchObject({ type: 'star_grew', fromType: 'brown_dwarf' });
  });

  it('sin gas cerca no hace nada', () => {
    const world = createWorld(rules);
    const bd = addStar(world, { mass: 0.05, x: 30, y: 30 }, rules);
    expect(forceIgnite(world, rules, bd)).toBe('no_gas');
    expect(bd.phase).toBe('brown_dwarf');
  });

  it('solo funciona con enanas marrones', () => {
    const world = createWorld(rules);
    const sun = addStar(world, { mass: 1, x: 30, y: 30 }, rules);
    expect(forceIgnite(world, rules, sun)).toBe('not_brown_dwarf');
  });
});

describe('Provocar supernova', () => {
  it('hace explotar ya una estrella de más de 8 soles', () => {
    const world = createWorld(rules);
    const big = addStar(world, { mass: 9, x: 30, y: 30 }, rules);
    expect(provokeSupernova(world, rules, big)).toBe(true);
    expect(big.phase).toBe('neutron_star');
    expect(drainEvents(world).some((e) => e.type === 'supernova')).toBe(true);
  });
});

describe('Agujero negro', () => {
  it('suelta un agujero negro de blackHoleMass soles', () => {
    const world = createWorld(rules);
    const bh = placeBlackHole(world, rules, 20, 20);
    expect(bh.phase).toBe('black_hole');
    expect(bh.mass).toBe(rules.powers.blackHoleMass);
    expect(drainEvents(world)[0]?.type).toBe('black_hole_placed');
  });
});

describe('Atraer', () => {
  it('marca la pareja una sola vez y no consigo misma', () => {
    const world = createWorld(rules);
    const a = addStar(world, { mass: 1, x: 10, y: 10 }, rules);
    const b = addStar(world, { mass: 1, x: 50, y: 10 }, rules);
    expect(attract(world, a, a)).toBe(false);
    expect(attract(world, a, b)).toBe(true);
    expect(attract(world, b, a)).toBe(true);
    expect(world.attractions).toEqual([[a.id, b.id]]);
  });
});

describe('Sembrar elemento', () => {
  it('solo siembra elementos ya forjados y en su grupo', () => {
    const world = createWorld(rules);
    expect(seedElement(world, rules, 26, 30, 30, 2, 1)).toBe(0);
    world.discovered[26] = { year: 0, factory: 'supernova', names: [] };
    expect(seedElement(world, rules, 26, 30, 30, 2, 1)).toBeGreaterThan(0);
    const i = cellKey(30, 30);
    expect(groupAt(world.gas, 4, i)).toBeGreaterThan(0);
    expect(metallicity(world.gas, i)).toBe(1);
  });
});
