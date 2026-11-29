// Resultados nuevos de los choques de planetas: despojo de hierro, expulsión rasante, fusión de
// gigantes, enana marrón y escombros con vida.
import { describe, expect, it } from 'vitest';
import { addBigMoon, moonCountOf } from '../src/sim/moons';
import achievementsJson from '../data/achievements.json';
import { AchievementTracker, type AchievementDef } from '../src/achievements/tracker';
import { rules, type Rules } from '../src/rules/config';
import { COMPOSITION_LENGTH } from '../src/rules/groups';
import type { Body } from '../src/sim/bodies';
import type { SimEvent } from '../src/sim/events';
import { advanceImpacts } from '../src/sim/impacts';
import { startLife } from '../src/sim/lifeState';
import { createSystem } from '../src/sim/multiples';
import { formPlanets, movePlanet, reclassify, type Planet } from '../src/sim/planets';
import { systemOf } from '../src/sim/starSystems';
import { addStar, createWorld, drainEvents, type World } from '../src/sim/world';

function withImpacts(patch: Partial<Rules['planets']['impacts']>): Rules {
  const r = structuredClone(rules);
  Object.assign(r.planets.impacts, { grazeChance: 0 }, patch);
  return r;
}
const CALM = withImpacts({});

function sun(world: World): Body {
  const composition = new Array<number>(COMPOSITION_LENGTH).fill(0);
  composition[0] = 70;
  composition[3] = 2;
  composition[4] = 2;
  return addStar(world, { mass: 1, x: 40, y: 30, composition }, rules);
}

function planet(
  world: World,
  host: Body,
  distance: number,
  cls: 'rocky' | 'giant' = 'rocky',
): Planet {
  const p = formPlanets(world, rules, host, 1)[0]!;
  p.cls = cls;
  p.distance = distance;
  // Misma masa por clase: a igualdad, gana el que recibe (las pruebas de tamaño la cambian).
  p.mass = cls === 'giant' ? 300 : 1;
  world.moons = world.moons.filter((m) => m.hostPlanetId !== p.id);
  p.rings = false;
  p.bars =
    cls === 'giant'
      ? { iron: 0.02, rock: 0.03, water: 0.05, gases: 0.9, carbon: 0 }
      : { iron: 0.3, rock: 0.6, water: 0.05, gases: 0.01, carbon: 0.04 };
  reclassify(world, rules, p, host);
  drainEvents(world);
  return p;
}

/** Lanza `striker` contra `target` con fuerza |ln(target / desde)| y deja que llegue. */
function crash(
  world: World,
  r: Rules,
  striker: Planet,
  target: Planet,
  fromAU: number,
): SimEvent[] {
  striker.distance = fromAU;
  expect(movePlanet(world, r, striker, target.distance)).toBe('impact');
  advanceImpacts(world, r, r.planets.impacts.travelSeconds);
  return drainEvents(world);
}

const impactOf = (events: SimEvent[]) => events.find((e) => e.type === 'planet_impact');
/** Distancia de salida para un golpe de fuerza `force` hacia `toAU`. */
const fromFor = (toAU: number, force: number) => toAU / Math.exp(force);

describe('despojo de hierro', () => {
  it('un golpe fuerte deja al otro de hierro, fundido', () => {
    const world = createWorld(rules, 1);
    const s = sun(world);
    const target = planet(world, s, 1);
    const striker = planet(world, s, 0.3);
    const ev = crash(world, CALM, striker, target, fromFor(1, 1.4));
    expect(impactOf(ev)).toMatchObject({ outcome: 'strip', level: 'hard', molten: true });
    expect(target.bars.iron).toBeGreaterThanOrEqual(rules.planets.ironRatio * target.bars.rock);
    // Al enfriarse el magma, queda de hierro (la lava manda mientras está fundido).
    target.impactHeatK = 0;
    reclassify(world, rules, target, s);
    expect(target.type).toBe('iron');
    expect(world.planets.map((p) => p.id)).toEqual([target.id]);
  });
});

describe('expulsión rasante', () => {
  it('brutal y rasante: el pequeño sale despedido como errante', () => {
    const r = withImpacts({ grazeChance: 1 });
    const world = createWorld(r, 1);
    const s = sun(world);
    const giant = planet(world, s, 8, 'giant');
    const small = planet(world, s, 1);
    const ev = crash(world, r, small, giant, fromFor(8, 2));
    expect(impactOf(ev)).toMatchObject({ outcome: 'eject', graze: true });
    expect(ev.find((e) => e.type === 'planet_ejected')).toMatchObject({
      id: small.id,
      cause: 'impact',
    });
    expect(world.rogues.map((x) => x.planet.id)).toEqual([small.id]);
    expect(world.planets.map((p) => p.id)).toEqual([giant.id]);
  });

  it('rasante pero no brutal: el resultado de siempre', () => {
    const r = withImpacts({ grazeChance: 1 });
    const world = createWorld(r, 1);
    const s = sun(world);
    const a = planet(world, s, 1);
    const b = planet(world, s, 0.8);
    expect(impactOf(crash(world, r, b, a, fromFor(1, 0.3)))).toMatchObject({ outcome: 'merge' });
  });
});

describe('dos gigantes', () => {
  it('se funden en uno con las lunas y los anillos de los dos', () => {
    const world = createWorld(rules, 1);
    const s = sun(world);
    const a = planet(world, s, 8, 'giant');
    const b = planet(world, s, 6, 'giant');
    addBigMoon(world, rules, a, s);
    addBigMoon(world, rules, a, s);
    for (let i = 0; i < 3; i++) addBigMoon(world, rules, b, s);
    b.rings = true;
    const ev = crash(world, CALM, b, a, 6);
    expect(impactOf(ev)).toMatchObject({ outcome: 'giant_merge' });
    expect(moonCountOf(world, a.id)).toBe(5);
    expect(a.rings).toBe(true);
    expect(world.planets.map((p) => p.id)).toEqual([a.id]);
  });

  it('a lo bestia nace una enana marrón que gira con la estrella', () => {
    const world = createWorld(rules, 1);
    const s = sun(world);
    const a = planet(world, s, 8, 'giant');
    const b = planet(world, s, 1, 'giant');
    const ev = crash(world, CALM, b, a, fromFor(8, 2));
    expect(impactOf(ev)).toMatchObject({ outcome: 'brown_dwarf' });
    const born = ev.find((e) => e.type === 'star_born')!;
    expect(born).toMatchObject({ starType: 'brown_dwarf', cause: 'impact' });
    expect(born.mass).toBe(rules.planets.impacts.brownDwarfMass);
    expect(systemOf(world, s)!.members.map((m) => m.id)).toContain(born.id);
    expect(world.planets).toEqual([]);
  });

  it('la enana marrón gira lejos: los demás planetas no salen despedidos', () => {
    const world = createWorld(rules, 1);
    const s = sun(world);
    const far = planet(world, s, 25);
    const a = planet(world, s, 8, 'giant');
    const b = planet(world, s, 1, 'giant');
    const ev = crash(world, CALM, b, a, fromFor(8, 2));
    expect(impactOf(ev)).toMatchObject({ outcome: 'brown_dwarf' });
    expect(world.planets.map((p) => p.id)).toEqual([far.id]);
    expect(ev.some((e) => e.type === 'planet_ejected')).toBe(false);
  });

  it('si el sistema ya está lleno, se funden sin más', () => {
    const r = withImpacts({});
    r.multiples.maxStars = 2;
    const world = createWorld(r, 1);
    const s = sun(world);
    const other = addStar(world, { mass: 0.5, x: 45, y: 30 }, r);
    createSystem(world, r, [s, other], [200], 'player');
    const a = planet(world, s, 8, 'giant');
    const b = planet(world, s, 1, 'giant');
    const ev = crash(world, r, b, a, fromFor(8, 2));
    expect(impactOf(ev)).toMatchObject({ outcome: 'giant_merge' });
    expect(world.bodies).toHaveLength(2);
  });
});

describe('escombros con vida', () => {
  it('los restos de un planeta con vida pueden sembrar otro habitable del sistema', () => {
    const r = withImpacts({ debrisLifeChance: 1 });
    const world = createWorld(r, 1);
    const s = sun(world);
    const home = planet(world, s, 1);
    const rock = planet(world, s, 0.15);
    const garden = planet(world, s, 1.2);
    garden.type = 'ocean';
    garden.elements = [...new Set([...garden.elements, 1, 6, 7, 8, 15, 16])];
    garden.bars = { iron: 0.2, rock: 0.4, water: 0.35, gases: 0.01, carbon: 0.04 };
    reclassify(world, r, garden, s);
    startLife(world, home, s);
    drainEvents(world);
    const ev = crash(world, r, rock, home, 0.15);
    expect(impactOf(ev)).toMatchObject({ outcome: 'belt' });
    expect(garden.type).toBe('ocean');
    expect(ev.find((e) => e.type === 'life_started')).toMatchObject({
      id: garden.id,
      origin: 'debris',
      fromId: home.id,
    });
  });

  it('sin vida en los pedazos no siembra nada', () => {
    const r = withImpacts({ debrisLifeChance: 1 });
    const world = createWorld(r, 1);
    const s = sun(world);
    const a = planet(world, s, 1);
    const b = planet(world, s, 0.15);
    planet(world, s, 1.2);
    const ev = crash(world, r, b, a, 0.15);
    expect(ev.some((e) => e.type === 'life_started')).toBe(false);
  });
});

describe('logros de los choques nuevos', () => {
  const tracker = () =>
    new AchievementTracker(achievementsJson as AchievementDef[], {
      count: () => 0,
      state: () => 0,
    });
  it.each([
    ['mercurio', { type: 'planet_impact', outcome: 'strip' }],
    ['carambola', { type: 'planet_impact', outcome: 'eject' }],
    ['gigante_de_gigantes', { type: 'planet_impact', outcome: 'giant_merge' }],
    ['estrella_de_mas', { type: 'planet_impact', outcome: 'brown_dwarf' }],
    ['arca_de_piedra', { type: 'life_started', origin: 'debris' }],
  ])('%s', (id, data) => {
    const ids = tracker()
      .onEvent({ year: 0, ...data } as SimEvent)
      .map((u) => u.def.id);
    expect(ids).toContain(id);
  });
});
