// Una prueba por fila de la tabla de combos de la sección 3 del GDD.
import { describe, expect, it } from 'vitest';
import { rules } from '../src/rules/config';
import { createStar, type Body, type StarSpec } from '../src/sim/bodies';
import { resolveCollision } from '../src/sim/collisions';
import { handleCannibals, handleCollisions } from '../src/sim/interactions';
import { addStar, createWorld, drainEvents, step, totalMass } from '../src/sim/world';

let nextId = 1;
const make = (spec: StarSpec): Body => createStar(nextId++, spec, rules);
const star = (mass: number, x = 10) => make({ mass, x, y: 10 });
const wd = (mass = 1) => make({ mass, x: 10, y: 10, phase: 'white_dwarf' });
const ns = (mass = 1.4) => make({ mass, x: 10, y: 10, phase: 'neutron_star' });
const bh = (mass = 10) => make({ mass, x: 10, y: 10, phase: 'black_hole' });

describe('combos de choque', () => {
  it('dos estrellas vivas: una con la suma de masas y su nuevo tipo', () => {
    const r = resolveCollision(star(5), star(4), rules);
    expect(r.combo).toBe('merge');
    expect(r.survivors).toHaveLength(1);
    expect(r.survivors[0]!.mass).toBe(9);
    expect(r.survivors[0]!.type).toBe('blue_giant');
    expect(r.events[0]).toMatchObject({ type: 'merge', kind: 'stars', fateChanged: true });
  });

  it('si la suma no cambia el destino, fateChanged es false', () => {
    const r = resolveCollision(star(1), star(0.5), rules);
    expect(r.events[0]!.fateChanged).toBe(false);
  });

  it('la fusión conserva el momento', () => {
    const a = make({ mass: 2, x: 10, y: 10, vx: 0.1 });
    const b = make({ mass: 1, x: 11, y: 10, vx: -0.2 });
    const m = resolveCollision(a, b, rules).survivors[0]!;
    expect(m.vx * m.mass).toBeCloseTo(a.vx * a.mass + b.vx * b.mass, 9);
  });

  it('enana blanca que recibe una estrella: engorda (y luego estallará si pasa de 1,4)', () => {
    const r = resolveCollision(wd(1), star(0.5), rules);
    expect(r.combo).toBe('accretion');
    expect(r.survivors[0]).toMatchObject({ phase: 'white_dwarf', mass: 1.5 });
  });

  it('dos enanas blancas: supernova Ia sin resto, con hierro y níquel', () => {
    const r = resolveCollision(wd(0.8), wd(0.9), rules);
    expect(r.combo).toBe('supernova_ia');
    expect(r.survivors).toHaveLength(0);
    expect(r.events[0]).toMatchObject({ type: 'supernova_ia', cause: 'merger' });
    expect(r.ejecta[0]).toMatchObject({ factory: 'supernova_ia' });
    expect(r.ejecta[0]!.mass).toBeCloseTo(1.7, 9);
  });

  it('dos estrellas de neutrones: kilonova y queda un agujero negro', () => {
    const r = resolveCollision(ns(), ns(), rules);
    expect(r.combo).toBe('kilonova');
    expect(r.survivors[0]!.phase).toBe('black_hole');
    expect(r.events[0]).toMatchObject({ type: 'kilonova', pair: 'ns_ns' });
    expect(r.events.some((e) => e.phase === 'black_hole' && e.cause === 'kilonova')).toBe(true);
    expect(r.ejecta[0]!.factory).toBe('kilonova');
    expect(r.survivors[0]!.mass + r.ejecta[0]!.mass).toBeCloseTo(2.8, 9);
  });

  it('estrella de neutrones y agujero negro: kilonova más débil', () => {
    const r = resolveCollision(ns(), bh(10), rules);
    expect(r.combo).toBe('kilonova_weak');
    expect(r.events[0]).toMatchObject({ type: 'kilonova', pair: 'ns_bh' });
    expect(r.ejecta[0]!.factory).toBe('kilonova_weak');
    const strong = resolveCollision(ns(), ns(), rules).ejecta[0]!.mass;
    expect(r.ejecta[0]!.mass).toBeLessThan(strong);
  });

  it('dos agujeros negros: uno mayor y una onda gravitatoria, sin elementos', () => {
    const r = resolveCollision(bh(10), bh(5), rules);
    expect(r.combo).toBe('black_hole_merge');
    expect(r.survivors[0]!.mass).toBeCloseTo(15 * (1 - rules.collisions.blackHoleMergeLoss), 9);
    expect(r.events[0]!.type).toBe('black_hole_merge');
    expect(r.ejecta).toHaveLength(0);
  });

  it('estrella que toca un agujero negro: se desgarra y su gas cae alrededor', () => {
    const r = resolveCollision(star(2), bh(10), rules);
    expect(r.combo).toBe('tidal_disruption');
    expect(r.survivors).toHaveLength(1);
    expect(r.survivors[0]!.phase).toBe('black_hole');
    expect(r.events.map((e) => e.type)).toEqual(['star_died', 'tidal_disruption']);
    expect(r.ejecta[0]).toMatchObject({ factory: 'tidal_disruption', mass: 2 });
  });

  it('el resto de choques: el más pesado se traga al otro', () => {
    const r = resolveCollision(ns(1.4), star(1), rules);
    expect(r.combo).toBe('swallow');
    expect(r.survivors[0]).toMatchObject({ phase: 'neutron_star', mass: 2.4 });
  });
});

describe('choques dentro del mundo', () => {
  it('dos estrellas que se tocan se fusionan y la masa se conserva', () => {
    const world = createWorld(rules);
    addStar(world, { mass: 3, x: 30, y: 30 }, rules);
    addStar(world, { mass: 2, x: 30.3, y: 30 }, rules);
    const before = totalMass(world, rules);
    handleCollisions(world, rules);
    expect(world.bodies).toHaveLength(1);
    expect(world.bodies[0]!.mass).toBe(5);
    expect(totalMass(world, rules)).toBeCloseTo(before, 6);
  });

  it('el agujero negro desgarra una estrella que pasa cerca sin tocarla', () => {
    const world = createWorld(rules);
    addStar(world, { mass: 10, x: 30, y: 30, phase: 'black_hole' }, rules);
    addStar(world, { mass: 1, x: 32, y: 30 }, rules);
    handleCollisions(world, rules);
    expect(world.bodies).toHaveLength(1);
    expect(drainEvents(world).some((e) => e.type === 'tidal_disruption')).toBe(true);
  });

  it('la kilonova en el mundo descubre el oro', () => {
    const world = createWorld(rules);
    addStar(world, { mass: 1.4, x: 30, y: 30, phase: 'neutron_star' }, rules);
    addStar(world, { mass: 1.4, x: 30.2, y: 30, phase: 'neutron_star' }, rules);
    handleCollisions(world, rules);
    expect(world.discovered[79]?.factory).toBe('kilonova');
    expect(world.bodies[0]!.phase).toBe('black_hole');
  });

  it('caníbal: la grande le roba gas a la pequeña y se anuncia una vez', () => {
    const world = createWorld(rules);
    const big = addStar(world, { mass: 6, x: 30, y: 30 }, rules);
    const small = addStar(world, { mass: 1, x: 32.5, y: 30 }, rules);
    handleCannibals(world, rules, 1e7);
    handleCannibals(world, rules, 1e7);
    expect(big.mass).toBeGreaterThan(6);
    expect(small.mass).toBeLessThan(1);
    expect(big.mass + small.mass).toBeCloseTo(7, 9);
    expect(drainEvents(world).filter((e) => e.type === 'cannibal')).toHaveLength(1);
  });

  it('Atraer junta dos estrellas lejanas hasta que chocan', () => {
    const world = createWorld(rules);
    const a = addStar(world, { mass: 1, x: 10, y: 30 }, rules);
    const b = addStar(world, { mass: 1, x: 80, y: 30 }, rules);
    world.attractions.push([a.id, b.id]);
    for (let i = 0; i < 2000 && world.bodies.length > 1; i++) step(world, rules);
    expect(world.bodies).toHaveLength(1);
    expect(world.attractions).toHaveLength(0);
  });
});
