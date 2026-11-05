// Estrellas múltiples en la simulación: nacer partidas, Órbita, captura, raíles, planetas,
// paso de gas, novas, espiral, estrellas fugitivas, logros y guardado.
import { describe, expect, it } from 'vitest';
import achievementsJson from '../data/achievements.json';
import { AchievementTracker, type AchievementDef } from '../src/achievements/tracker';
import { rules } from '../src/rules/config';
import type { Rules } from '../src/rules/config';
import { COMPOSITION_LENGTH } from '../src/rules/groups';
import { inspiralYearsLeft, mapRadiusCells } from '../src/rules/multiples';
import { SAVE_VERSION, deserialize, serialize } from '../src/save/serialize';
import type { Body } from '../src/sim/bodies';
import type { SimEvent } from '../src/sim/events';
import { applyAttractions } from '../src/sim/interactions';
import { updateMultiples } from '../src/sim/multipleInteractions';
import { bindStars, createSystem, formBirthSystem, splitProtostar } from '../src/sim/multiples';
import {
  formPlanets,
  movePlanet,
  planetClimate,
  planetsOf,
  startDisk,
  type Planet,
} from '../src/sim/planets';
import { createProtostar, releaseProtostar } from '../src/sim/protostar';
import { coreOf, moveSystems, orbitLimits, systemOf } from '../src/sim/starSystems';
import {
  addStar,
  createWorld,
  drainEvents,
  emit,
  removeBody,
  step,
  type World,
} from '../src/sim/world';

const m = rules.multiples;
const types = (events: SimEvent[]) => events.map((e) => e.type);

function withRules(patch: (r: Rules) => void): Rules {
  const r = structuredClone(rules);
  patch(r);
  return r;
}

function metalRich(): number[] {
  const c = new Array(COMPOSITION_LENGTH).fill(0);
  c[0] = 0.7;
  c[1] = 0.24;
  c[3] = 0.03;
  c[4] = 0.03;
  return c;
}

/** Una pareja ya ligada a `sepAU`. */
function pair(world: World, r: Rules, a: Partial<Body>, b: Partial<Body>, sepAU: number) {
  const s1 = addStar(world, { mass: 1, x: 40, y: 30, composition: metalRich(), ...a }, r);
  const s2 = addStar(world, { mass: 0.8, x: 41, y: 30, composition: metalRich(), ...b }, r);
  const sys = createSystem(world, r, [s1, s2], [sepAU], 'player');
  drainEvents(world);
  return { s1, s2, sys };
}

describe('nacer partidas', () => {
  it('una nube que se parte da varias estrellas con toda la masa, en un sistema', () => {
    const r = withRules((x) => {
      x.multiples.splitChance = 1;
      x.multiples.extraChance = 1;
      x.multiples.maxStars = 3;
    });
    const world = createWorld(r, 3);
    const proto = createProtostar(40, 30);
    proto.mass = 3;
    proto.composition = metalRich();
    releaseProtostar(world, r, proto);
    expect(world.bodies).toHaveLength(3);
    expect(world.bodies.reduce((s, b) => s + b.mass, 0)).toBeCloseTo(3);
    expect(world.systems).toHaveLength(1);
    expect(world.systems[0]!.members.map((x) => x.level)).toEqual([0, 0, 1]);
    const ev = drainEvents(world);
    expect(types(ev).filter((t) => t === 'star_born')).toHaveLength(3);
    expect(ev.find((e) => e.type === 'system_formed')).toMatchObject({ stars: 3, origin: 'birth' });
  });

  it('sin suerte o con poca masa, sale una sola', () => {
    const r = withRules((x) => (x.multiples.splitChance = 0));
    const world = createWorld(r);
    const star = addStar(world, { mass: 2, x: 10, y: 10 }, r);
    expect(splitProtostar(world, r, star)).toEqual([star]);
    expect(formBirthSystem(world, r, [star])).toBeNull();
  });
});

describe('Órbita y captura', () => {
  it('lejos no se puede; cerca forma una pareja; muy cerca, cerrada', () => {
    const world = createWorld(rules);
    const a = addStar(world, { mass: 1, x: 20, y: 30 }, rules);
    const far = addStar(world, { mass: 1, x: 20 + m.bindCells + 1, y: 30 }, rules);
    expect(bindStars(world, rules, far, a)).toBe('too_far');
    const near = addStar(world, { mass: 0.5, x: 20, y: 30 + m.tightCells + 1 }, rules);
    expect(bindStars(world, rules, near, a)).toBe('formed');
    expect(coreOf(systemOf(world, a)!)[0]!.sepAU).toBeGreaterThan(m.closeAU);
    const w2 = createWorld(rules);
    const b = addStar(w2, { mass: 1, x: 20, y: 30 }, rules);
    const tight = addStar(w2, { mass: 0.5, x: 21, y: 30 }, rules);
    bindStars(w2, rules, tight, b);
    expect(coreOf(systemOf(w2, b)!)[0]!.sepAU).toBeLessThanOrEqual(m.closeAU);
  });

  it('la tercera entra por fuera, más lejos que la pareja; con maxStars, no cabe más', () => {
    const r = withRules((x) => (x.multiples.maxStars = 3));
    const world = createWorld(r);
    const { s1 } = pair(world, r, {}, {}, 1);
    const third = addStar(world, { mass: 0.3, x: 44, y: 30 }, r);
    expect(bindStars(world, r, third, s1)).toBe('grew');
    const sys = systemOf(world, s1)!;
    const outer = sys.members.find((x) => x.id === third.id)!;
    expect(outer.level).toBe(1);
    expect(outer.sepAU).toBeGreaterThanOrEqual(r.multiples.hierarchyFactor);
    expect(types(drainEvents(world))).toContain('system_grew');
    const fourth = addStar(world, { mass: 0.3, x: 45, y: 30 }, r);
    expect(bindStars(world, r, fourth, s1)).toBe('full');
  });

  it('dos estrellas que se cruzan cerca y despacio quedan ligadas', () => {
    const world = createWorld(rules);
    addStar(world, { mass: 1, x: 30, y: 30 }, rules);
    addStar(world, { mass: 1, x: 30 + m.captureCells * 0.8, y: 30 }, rules);
    updateMultiples(world, rules, 1000);
    expect(world.systems).toHaveLength(1);
    expect(drainEvents(world).find((e) => e.type === 'system_formed')).toMatchObject({
      origin: 'capture',
    });
  });

  it('Atraer las suelta del sistema para que puedan chocar', () => {
    const world = createWorld(rules);
    const { s1, s2 } = pair(world, rules, {}, {}, 1);
    world.attractions.push([s1.id, s2.id]);
    applyAttractions(world, rules);
    expect(s1.systemId).toBeUndefined();
    expect(world.systems).toHaveLength(0);
  });
});

describe('raíles', () => {
  it('giran sin acercarse y el sistema se mueve entero', () => {
    const world = createWorld(rules);
    const { s1, s2, sys } = pair(world, rules, {}, {}, 1);
    const sep = mapRadiusCells(1, 0, rules);
    expect(Math.hypot(s1.x - s2.x, s1.y - s2.y)).toBeCloseTo(sep);
    const angle = coreOf(sys)[0]!.angle;
    for (let i = 0; i < 600; i++) step(world, rules);
    expect(world.bodies).toHaveLength(2);
    expect(Math.hypot(s1.x - s2.x, s1.y - s2.y)).toBeCloseTo(sep);
    expect(coreOf(sys)[0]!.angle).not.toBe(angle);
    // Un empujón a una arrastra al centro (y a la otra).
    const x0 = sys.x;
    s1.vx += 0.1;
    s2.vx += 0.1;
    moveSystems(world, rules, 0.01);
    expect(sys.x).toBeGreaterThan(x0);
  });

  it('si una desaparece, el sistema se deshace', () => {
    const world = createWorld(rules);
    const { s1, s2 } = pair(world, rules, {}, {}, 1);
    removeBody(world, s2.id);
    updateMultiples(world, rules, 1000);
    expect(world.systems).toHaveLength(0);
    expect(s1.systemId).toBeUndefined();
  });
});

describe('planetas en estrellas múltiples', () => {
  it('pareja cerrada: los planetas son de la mayor, giran alrededor de las dos y lejos', () => {
    const world = createWorld(rules, 5);
    const { s1, s2 } = pair(world, rules, {}, {}, 0.5);
    const ps = formPlanets(world, rules, s1, 8);
    expect(ps.length).toBeGreaterThan(0);
    for (const p of ps) {
      expect(p.circumbinary).toBe(true);
      expect(p.distance).toBeGreaterThanOrEqual(m.pTypeFactor * 0.5);
    }
    expect(startDisk(world, rules, s2)).toBe(0);
    // Con dos soles hace más calor que con uno.
    const p = ps[0]!;
    const twoSuns = planetClimate(p, s1, rules).tempK;
    p.circumbinary = false;
    expect(planetClimate(p, s1, rules).tempK).toBeLessThan(twoSuns);
  });

  it('al ligar en pareja cerrada, los planetas de dentro salen despedidos y los de fuera se quedan', () => {
    const world = createWorld(rules);
    const a = addStar(world, { mass: 1, x: 30, y: 30, composition: metalRich() }, rules);
    const b = addStar(world, { mass: 0.6, x: 31, y: 30, composition: metalRich() }, rules);
    const [inner, outer] = formPlanets(world, rules, a, 2) as [Planet, Planet];
    const [small] = formPlanets(world, rules, b, 1) as [Planet];
    inner.distance = 0.3;
    outer.distance = 20;
    small.distance = 25;
    drainEvents(world);
    createSystem(world, rules, [a, b], [0.5], 'player');
    const ev = drainEvents(world);
    expect(ev.find((e) => e.type === 'planet_ejected' && e.id === inner.id)).toMatchObject({
      cause: 'unstable_orbit',
    });
    expect(outer.circumbinary).toBe(true);
    // El planeta lejano de la pequeña pasa a girar alrededor de las dos.
    expect(small.hostId).toBe(a.id);
    expect(planetsOf(world, a.id).map((p) => p.id)).toEqual([outer.id, small.id]);
  });

  it('empujar un planeta a la zona prohibida lo lanza fuera', () => {
    const world = createWorld(rules);
    const { s1 } = pair(world, rules, {}, {}, 100);
    const [p] = formPlanets(world, rules, s1, 1) as [Planet];
    p.distance = 1;
    const max = orbitLimits(world, rules, s1).maxAU;
    expect(max).toBeCloseTo(m.sTypeFactor * 100);
    expect(movePlanet(world, rules, p, max * 1.5)).toBe('ejected');
  });
});

describe('lo que pasa dentro de la pareja', () => {
  it('una gigante roja le pasa gas a su compañera (una sola vez en el diario)', () => {
    const world = createWorld(rules);
    const { s1, s2 } = pair(world, rules, { phase: 'red_giant', mass: 1.5 }, { mass: 0.5 }, 1);
    for (let i = 0; i < 3; i++) updateMultiples(world, rules, 1e6);
    expect(s2.mass).toBeCloseTo(0.5 + 3 * m.transferPerMy);
    expect(s1.mass).toBeCloseTo(1.5 - 3 * m.transferPerMy);
    expect(types(drainEvents(world)).filter((t) => t === 'mass_transfer')).toHaveLength(1);
  });

  it('una enana blanca que roba gas hace novas y acaba en supernova Ia', () => {
    const world = createWorld(rules);
    const { s2 } = pair(world, rules, { mass: 1 }, { phase: 'white_dwarf', mass: 1 }, 1);
    updateMultiples(world, rules, m.novaEveryMy * 1e6);
    expect(drainEvents(world).find((e) => e.type === 'nova')).toMatchObject({ count: 1 });
    s2.mass = rules.stars.chandrasekhar - m.transferPerMy / 2;
    updateMultiples(world, rules, 1e6);
    step(world, rules);
    expect(types(drainEvents(world))).toContain('supernova_ia');
    expect(world.systems).toHaveLength(0);
  });

  it('dos estrellas de neutrones caen en espiral y acaban en kilonova', () => {
    const world = createWorld(rules);
    pair(
      world,
      rules,
      { phase: 'neutron_star', mass: 1.4 },
      { phase: 'neutron_star', mass: 1.3 },
      1,
    );
    updateMultiples(world, rules, 1000);
    const start = drainEvents(world).find((e) => e.type === 'inspiral')!;
    expect(start.yearsLeft).toBeCloseTo(inspiralYearsLeft(1, rules), -4);
    updateMultiples(world, rules, inspiralYearsLeft(1, rules) + 1e6);
    const ev = drainEvents(world);
    expect(ev.find((e) => e.type === 'binary_merged')).toMatchObject({ combo: 'kilonova' });
    expect(types(ev)).toContain('kilonova');
  });

  it('una supernova puede lanzar a su compañera como estrella fugitiva', () => {
    const r = withRules((x) => (x.multiples.unbindChance = 1));
    const world = createWorld(r);
    const { s1, s2 } = pair(world, r, { mass: 12 }, { mass: 1 }, 1);
    emit(world, { type: 'supernova', id: s1.id, x: s1.x, y: s1.y });
    updateMultiples(world, r, 1000);
    expect(s2.systemId).toBeUndefined();
    expect(Math.hypot(s2.vx, s2.vy)).toBeCloseTo(r.multiples.runawaySpeed);
    expect(types(drainEvents(world))).toContain('runaway_star');
  });
});

describe('logros de estrellas múltiples', () => {
  const tracker = () =>
    new AchievementTracker(achievementsJson as AchievementDef[], {
      count: () => 0,
      state: () => 0,
    });
  const ev = (type: string, data: Record<string, unknown> = {}): SimEvent => ({
    type,
    year: 0,
    ...data,
  });

  it.each([
    ['bailando_juntas', ev('system_formed', { stars: 2 })],
    ['tres_son_multitud', ev('system_grew', { stars: 3 })],
    ['cinco_soles', ev('system_formed', { stars: 5 })],
    ['vampira', ev('mass_transfer')],
    ['nova_repetida', ev('nova', { count: 3 })],
    ['estrella_fugitiva', ev('runaway_star')],
    ['cuenta_atras_de_oro', ev('binary_merged', { combo: 'kilonova' })],
    ['doble_atardecer', ev('life_started', { circumbinary: true })],
  ])('%s', (id, event) => {
    expect(
      tracker()
        .onEvent(event)
        .map((u) => u.def.id),
    ).toContain(id);
  });

  it('una nova suelta o vida con un sol no cuentan', () => {
    const ids = tracker()
      .onEvent(ev('nova', { count: 1 }))
      .concat(tracker().onEvent(ev('life_started', { circumbinary: false })))
      .map((u) => u.def.id);
    expect(ids).not.toContain('nova_repetida');
    expect(ids).not.toContain('doble_atardecer');
  });
});

describe('guardado', () => {
  const emptyTracker = () =>
    new AchievementTracker([], { count: () => 0, state: () => 0 }).toState();

  it('los sistemas se guardan y se cargan', () => {
    const world = createWorld(rules);
    const { s1 } = pair(world, rules, {}, {}, 1);
    const loaded = deserialize(serialize(world, emptyTracker(), 0), rules)!;
    expect(loaded.world.systems).toEqual(world.systems);
    expect(loaded.world.bodies.find((b) => b.id === s1.id)!.systemId).toBe(s1.systemId);
    // Los sistemas llegaron con la versión 9; las siguientes los siguen guardando.
    expect(SAVE_VERSION).toBeGreaterThanOrEqual(9);
  });

  it('una partida de la versión 8 carga sin sistemas', () => {
    const world = createWorld(rules);
    const raw = JSON.parse(serialize(world, emptyTracker(), 0));
    raw.version = 8;
    delete raw.world.systems;
    delete raw.world.nextSystemId;
    delete raw.world.systemSeq;
    const loaded = deserialize(JSON.stringify(raw), rules)!;
    expect(loaded.world.systems).toEqual([]);
    expect(loaded.world.nextSystemId).toBe(1);
  });
});
