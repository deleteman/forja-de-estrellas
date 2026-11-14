import { describe, expect, it } from 'vitest';
import { rules } from '../src/rules/config';
import { deathKindForMass, lifetimeMy, remnantForMass, remnantMass } from '../src/rules/stars';
import { addStar, createWorld, drainEvents, step, totalMass } from '../src/sim/world';
import { touchBody } from '../src/sim/star';
import { forceSupernova } from '../src/sim/fates/massive';
import { addGasAt, cellKey } from '../src/sim/gas';
import type { Body } from '../src/sim/bodies';
import type { World } from '../src/sim/state';

describe('destino por masa', () => {
  it.each([
    [0.05, 'fades', 'fades'],
    [0.08, 'none', 'none'],
    [0.3, 'none', 'none'],
    [0.5, 'white_dwarf', 'planetary_nebula'],
    [1, 'white_dwarf', 'planetary_nebula'],
    [2, 'white_dwarf', 'planetary_nebula'],
    [7.9, 'white_dwarf', 'planetary_nebula'],
    [8, 'neutron_star', 'supernova'],
    [24.9, 'neutron_star', 'supernova'],
    [25, 'black_hole', 'supernova'],
    [39.9, 'black_hole', 'supernova'],
    [40, 'black_hole', 'direct_collapse'],
    [80, 'black_hole', 'direct_collapse'],
  ])('%f soles → %s por %s', (mass, remnant, death) => {
    expect(remnantForMass(mass, rules)).toBe(remnant);
    expect(deathKindForMass(mass, rules)).toBe(death);
  });

  it('las enanas blancas nunca pasan del límite de Chandrasekhar al nacer', () => {
    for (const m of [0.5, 1, 4, 7.99]) {
      expect(remnantMass(m, rules)).toBeLessThan(rules.stars.chandrasekhar);
    }
    expect(remnantMass(10, rules)).toBe(rules.remnants.neutronStarMass);
  });
});

describe('fórmula de vida T = 10000 · M^-2,5', () => {
  it.each([
    [1, 10_000],
    [2, 1767.8],
    [8, 55.2],
    [25, 3.2],
  ])('%f soles viven %f millones de años', (mass, my) => {
    expect(lifetimeMy(mass, rules)).toBeCloseTo(my, 0);
  });
});

/** Avanza el mundo con pasos largos hasta que se cumpla la condición. */
function runUntil(world: World, done: () => boolean, years: number, seconds = 0.02, max = 20_000) {
  for (let i = 0; i < max && !done(); i++) step(world, rules, years, seconds);
}

function types(world: World) {
  return drainEvents(world).map((e) => (e.type === 'star_phase' ? `phase:${e.phase}` : e.type));
}

describe('máquina de estados de la estrella', () => {
  it('tipo Sol: secuencia principal → gigante roja → nebulosa → enana blanca', () => {
    const world = createWorld(rules);
    const star = addStar(world, { mass: 1, x: 40, y: 30 }, rules);
    runUntil(world, () => star.phase === 'red_giant', 1e8);
    expect(star.age).toBeGreaterThanOrEqual(0.9 * 1e10);
    runUntil(world, () => star.phase === 'nebula', 1e8);
    runUntil(world, () => star.phase === 'white_dwarf', 1e6, 0.1);
    // Nace con la masa de su resto y luego traga algo del gas de su nebulosa (sim/accretion.ts).
    expect(star.mass).toBeCloseTo(remnantMass(1, rules), 2);
    expect(star.mass).toBeGreaterThanOrEqual(remnantMass(1, rules));
    const seen = types(world);
    expect(seen).toEqual(
      expect.arrayContaining([
        'phase:red_giant',
        'star_died',
        'nebula',
        'phase:nebula',
        'phase:white_dwarf',
      ]),
    );
    expect(seen).toContain('element_discovered');
    expect(world.discovered[6]?.factory).toBe('planetary_nebula');
    expect(world.discovered[26]).toBeUndefined();
  });

  it('la nebulosa dura segundos reales, no años', () => {
    const world = createWorld(rules);
    const star = addStar(world, { mass: 1, x: 40, y: 30 }, rules);
    runUntil(world, () => star.phase === 'nebula', 1e8);
    for (let i = 0; i < 10; i++) step(world, rules, 1e9, 0.1); // muchísimos años, 1 s real
    expect(star.phase).toBe('nebula');
    for (let i = 0; i < 25; i++) step(world, rules, 1, 0.1);
    expect(star.phase).toBe('white_dwarf');
  });

  it('gigante azul: parpadeo de hierro de 2 s → supernova → estrella de neutrones', () => {
    const world = createWorld(rules);
    const star = addStar(world, { mass: 12, x: 40, y: 30 }, rules);
    runUntil(world, () => star.phase === 'iron_flash', 1e6);
    const flashEvents = drainEvents(world);
    expect(flashEvents.some((e) => e.type === 'star_phase' && e.phase === 'iron_flash')).toBe(true);
    for (let i = 0; i < 19; i++) step(world, rules, 1e6, 0.1);
    expect(star.phase).toBe('iron_flash');
    step(world, rules, 1e6, 0.11);
    expect(star.phase).toBe('neutron_star');
    expect(star.mass).toBeCloseTo(rules.remnants.neutronStarMass, 2);
    const seen = types(world);
    expect(seen).toEqual(expect.arrayContaining(['star_died', 'supernova', 'phase:neutron_star']));
    expect(world.discovered[26]?.factory).toBe('supernova');
    expect(world.discovered[50]?.factory).toBe('supernova');
    expect(world.discovered[79]).toBeUndefined();
  });

  it('la supernova conserva la masa: lo que no queda en el cadáver vuelve al gas', () => {
    const world = createWorld(rules);
    const star = addStar(world, { mass: 12, x: 40, y: 30 }, rules);
    const before = totalMass(world, rules);
    runUntil(world, () => star.phase === 'neutron_star', 1e6, 0.5);
    expect(totalMass(world, rules)).toBeCloseTo(before, 3);
  });

  it('hipergigante de 30 soles: supernova y agujero negro por colapso', () => {
    const world = createWorld(rules);
    const star = addStar(world, { mass: 30, x: 40, y: 30 }, rules);
    runUntil(world, () => star.phase === 'black_hole', 1e5, 0.5);
    const events = drainEvents(world);
    expect(events.some((e) => e.type === 'supernova')).toBe(true);
    expect(events.find((e) => e.phase === 'black_hole')?.cause).toBe('collapse');
  });

  it('más de 40 soles: colapso directo, sin supernova', () => {
    const world = createWorld(rules);
    const star = addStar(world, { mass: 45, x: 40, y: 30 }, rules);
    runUntil(world, () => star.phase === 'black_hole', 1e5, 0.5);
    const events = drainEvents(world);
    expect(events.some((e) => e.type === 'supernova')).toBe(false);
    expect(events.find((e) => e.type === 'star_died')?.cause).toBe('direct_collapse');
    expect(star.mass).toBeCloseTo(45 * rules.remnants.directCollapseFraction, 6);
  });

  it('la enana roja no muere y la enana marrón solo se apaga', () => {
    const world = createWorld(rules);
    const red = addStar(world, { mass: 0.3, x: 20, y: 20 }, rules);
    const brown = addStar(world, { mass: 0.05, x: 70, y: 40 }, rules);
    for (let i = 0; i < 100; i++) step(world, rules, 1e9, 0.1);
    expect(red.phase).toBe('main_sequence');
    expect(brown.phase).toBe('brown_dwarf');
    expect(drainEvents(world).filter((e) => e.type === 'star_died')).toHaveLength(0);
  });

  it('una enana blanca que pasa de 1,4 soles explota como supernova Ia', () => {
    const world = createWorld(rules);
    const wd = addStar(world, { mass: 1.3, x: 40, y: 30, phase: 'white_dwarf' }, rules);
    step(world, rules);
    expect(world.bodies).toContain(wd);
    wd.mass = 1.41;
    step(world, rules);
    expect(world.bodies).not.toContain(wd);
    const ia = drainEvents(world).find((e) => e.type === 'supernova_ia');
    expect(ia?.cause).toBe('accretion');
    expect(world.discovered[26]?.factory).toBe('supernova_ia');
    expect(world.discovered[27]).toBeUndefined(); // el cobalto es de la supernova de colapso
  });

  it('la estrella de neutrones que engorda demasiado colapsa en agujero negro', () => {
    const world = createWorld(rules);
    const ns = addStar(world, { mass: 1.4, x: 40, y: 30, phase: 'neutron_star' }, rules);
    ns.mass = rules.remnants.neutronToBlackHole + 0.1;
    step(world, rules);
    expect(ns.phase).toBe('black_hole');
  });

  it('el agujero negro traga gas de su alrededor sin perder masa', () => {
    const world = createWorld(rules);
    const bh = addStar(world, { mass: 10, x: 40.5, y: 30.5, phase: 'black_hole' }, rules);
    addGasAt(world.gas, cellKey(40, 30), 3, rules.gas.primordial);
    const before = totalMass(world, rules);
    for (let i = 0; i < 50; i++) step(world, rules);
    expect(bh.mass).toBeGreaterThan(10);
    expect(totalMass(world, rules)).toBeCloseTo(before, 4);
  });

  it('tocar una estrella que funde hierro emite iron_touched', () => {
    const world = createWorld(rules);
    const star: Body = addStar(world, { mass: 12, x: 40, y: 30 }, rules);
    touchBody(world, rules, star);
    expect(drainEvents(world)).toHaveLength(0);
    star.phase = 'iron_flash';
    touchBody(world, rules, star);
    expect(drainEvents(world)[0]?.type).toBe('iron_touched');
  });

  it('Provocar supernova solo funciona con estrellas masivas vivas', () => {
    const world = createWorld(rules);
    const ctx = { world, rules, years: 0, seconds: 0 };
    const sun = addStar(world, { mass: 1, x: 10, y: 10 }, rules);
    const big = addStar(world, { mass: 10, x: 60, y: 40 }, rules);
    expect(forceSupernova(sun, ctx)).toBe(false);
    expect(forceSupernova(big, ctx)).toBe(true);
    expect(big.phase).toBe('neutron_star');
    expect(forceSupernova(big, ctx)).toBe(false);
  });
});
