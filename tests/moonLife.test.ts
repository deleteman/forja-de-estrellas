// Vida bajo el hielo (fase 10, anexo 1 § 2; src/rules/life.ts y src/sim/moonLife.ts): aparece con
// el calor de la marea tras 750 M años, nunca pasa de Vida compleja, sobrevive a una supernova y
// se sabe que hay océano cuando brilla por las grietas o una civilización Espacial lo sondea.
import { describe, expect, it } from 'vitest';
import { rules } from '../src/rules/config';
import {
  stageIndex,
  underIceCap,
  underIceConditions,
  underIceDue,
  lifeYears,
} from '../src/rules/life';
import { MOONS } from '../src/rules/moons';
import { stuckReason } from '../src/render/ui/stuckText';
import type { Civ } from '../src/sim/civ';
import { applyCatastrophes, lifeStatus, updateLife } from '../src/sim/life';
import { checkMoons } from '../src/sim/moonLife';
import { moonBody, updateMoons } from '../src/sim/moons';
import { destroyPlanet, formPlanets, type Planet } from '../src/sim/planets';
import { addStar, createWorld, drainEvents, emit, type World } from '../src/sim/world';
import type { Body } from '../src/sim/bodies';

const CHNOPS = rules.life.chnops;

function iceMoonWorld(over: { elements?: number[]; ocean?: boolean } = {}): {
  world: World;
  star: Body;
  host: Planet;
  moon: Planet;
} {
  const world = createWorld(rules, 4);
  const comp = new Array(11).fill(0);
  comp[0] = 70;
  comp[1] = 24;
  comp[3] = 3;
  comp[4] = 3;
  const star = addStar(world, { mass: 1, x: 40, y: 30, composition: comp }, rules);
  const host = formPlanets(world, rules, star, 1)[0]!;
  world.moons = [];
  host.cls = 'giant';
  host.distance = 30;
  const moon = moonBody(
    host,
    {
      orbit: 3,
      angle: 0,
      tide: 'high',
      ocean: over.ocean ?? true,
      mass: 0.01,
      bars: { iron: 0.05, rock: 0.4, water: 0.5, gases: 0.05, carbon: 0 },
    },
    world.nextMoonId++,
    world.year,
  );
  moon.elements = over.elements ?? [...CHNOPS];
  world.moons.push(moon);
  updateMoons(world, rules);
  drainEvents(world);
  return { world, star, host, moon };
}

const MY = 1e6;
const types = (w: World) => drainEvents(w).map((e) => e.type);

describe('reglas puras', () => {
  it('bajo el hielo solo hace falta el océano y CHNOPS (ni zona templada ni agua)', () => {
    expect(underIceConditions({ planetType: 'under_ice_ocean', elements: CHNOPS }, rules)).toEqual({
      ocean: true,
      chnops: true,
    });
    expect(underIceConditions({ planetType: 'icy_moon', elements: CHNOPS }, rules).ocean).toBe(
      false,
    );
    expect(
      underIceConditions({ planetType: 'under_ice_ocean', elements: [1, 6] }, rules).chnops,
    ).toBe(false);
  });

  it('pide underIce.stableMy (750 M años), más que un planeta', () => {
    expect(MOONS.underIce.stableMy).toBeGreaterThan(rules.life.stableMy);
    expect(underIceDue(lifeYears(MOONS.underIce.stableMy, rules) - 1, rules)).toBe(false);
    expect(underIceDue(lifeYears(MOONS.underIce.stableMy, rules), rules)).toBe(true);
  });

  it('el tope es Vida compleja, por debajo de la civilización', () => {
    expect(underIceCap(rules)).toBe(stageIndex('complex', rules));
    expect(underIceCap(rules)).toBeLessThan(stageIndex(rules.life.civFrom, rules));
  });
});

describe('en una luna con océano bajo el hielo', () => {
  it('es de ese tipo aunque esté lejísimos de la zona templada', () => {
    const { moon } = iceMoonWorld();
    expect(moon.type).toBe('under_ice_ocean');
  });

  it('la vida aparece a los 750 M años de estabilidad, no antes (`moon_life_started`)', () => {
    const { world, moon } = iceMoonWorld();
    checkMoons(world, rules, 700 * MY);
    expect(moon.life).toBeNull();
    checkMoons(world, rules, 50 * MY);
    expect(moon.life).not.toBeNull();
    expect(types(world)).toEqual(expect.arrayContaining(['life_started', 'moon_life_started']));
  });

  it('el bucle de la vida del juego (updateLife) también la hace aparecer', () => {
    const { world, moon } = iceMoonWorld();
    const step = 50 * MY;
    for (let y = 0; y <= 900 * MY && !moon.life; y += step) {
      world.year += step;
      updateLife(world, rules, step);
    }
    expect(moon.life).not.toBeNull();
  });

  it('sin CHNOPS o sin océano no hay vida', () => {
    for (const w of [iceMoonWorld({ elements: [1, 2] }), iceMoonWorld({ ocean: false })]) {
      checkMoons(w.world, rules, 5000 * MY);
      expect(w.moon.life).toBeNull();
    }
  });

  it('nunca pasa de Vida compleja, y la ficha dice por qué', () => {
    const { world, moon } = iceMoonWorld();
    for (let i = 0; i < 40; i++) checkMoons(world, rules, 500 * MY);
    expect(moon.life!.stage).toBe(stageIndex('complex', rules));
    expect(moon.life!.civId).toBeNull();
    expect(world.civs).toHaveLength(0);
    expect(stuckReason(lifeStatus(world, rules, moon)!)).toBe('bajo el hielo no hay Tribus');
  });

  it('con la vida compleja brilla por las grietas: se sabe que hay océano', () => {
    const { world, moon } = iceMoonWorld();
    checkMoons(world, rules, 800 * MY);
    expect(moon.moon!.oceanFound).toBeFalsy();
    for (let i = 0; i < 10 && moon.life!.stage < stageIndex('complex', rules); i++) {
      checkMoons(world, rules, 500 * MY);
    }
    expect(moon.moon!.oceanFound).toBe(true);
    const found = drainEvents(world).find((e) => e.type === 'moon_ocean_found');
    expect(found).toMatchObject({ id: moon.id, by: 'glow', hasLife: true });
    expect(moon.history.some((h) => h.kind === 'ocean_found' && h.from === 'glow')).toBe(true);
  });

  it('sobrevive a una supernova cercana: el hielo la protege', () => {
    const { world, star, moon } = iceMoonWorld();
    checkMoons(world, rules, 800 * MY);
    drainEvents(world);
    world.lifeSeq = world.nextSeq - 1;
    emit(world, { type: 'supernova', x: star.x + 1, y: star.y });
    applyCatastrophes(world, rules);
    expect(moon.life).not.toBeNull();
    const survived = drainEvents(world).find((e) => e.type === 'life_survived');
    expect(survived).toMatchObject({ id: moon.id, underIce: true, cause: 'supernova' });
  });

  it('una civilización Espacial del sistema la sondea (`moon_ocean_found` con quién)', () => {
    const { world, host, moon } = iceMoonWorld();
    const home = formPlanets(world, rules, findStar(world), 1)[0]!;
    const civ = { id: 7, name: 'Ulu', stage: stageIndex('space', rules) } as Civ;
    world.civs.push(civ);
    home.life = { stage: civ.stage, stageYears: 0, origin: 'natural', civId: civ.id, since: 0 };
    drainEvents(world);
    // Una Industrial no sondea.
    civ.stage = stageIndex('industrial', rules);
    checkMoons(world, rules, 1 * MY);
    expect(moon.moon!.oceanFound).toBeFalsy();
    civ.stage = stageIndex('space', rules);
    checkMoons(world, rules, 1 * MY);
    expect(moon.moon!.oceanFound).toBe(true);
    expect(drainEvents(world).find((e) => e.type === 'moon_ocean_found')).toMatchObject({
      by: 'probe',
      civId: 7,
      planetId: host.id,
    });
  });

  it('si su planeta se destruye, su vida se acaba (`life_ended`)', () => {
    const { world, host, moon } = iceMoonWorld();
    checkMoons(world, rules, 800 * MY);
    drainEvents(world);
    world.lifeSeq = world.nextSeq - 1;
    destroyPlanet(world, host, 'erased');
    applyCatastrophes(world, rules);
    const ended = drainEvents(world).find((e) => e.type === 'life_ended');
    expect(ended).toMatchObject({ id: moon.id, cause: 'erased' });
  });
});

function findStar(world: World): Body {
  return world.bodies[0]!;
}
