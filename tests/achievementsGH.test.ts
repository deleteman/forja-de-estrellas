// Logros G (Científico loco) y H (Retos y comunidad): las formas nuevas de condición (estado en el
// momento del evento y valores distintos), los recuentos y estados nuevos y cada logro.
import { describe, expect, it } from 'vitest';
import achievementsJson from '../data/achievements.json';
import { leafKey, matchesEvent } from '../src/achievements/conditions';
import { AchievementTracker, type AchievementDef } from '../src/achievements/tracker';
import { rules as base } from '../src/rules/config';
import { withLaws } from '../src/rules/laws';
import { countOf, solarSystems, stateOf } from '../src/sim/counts';
import type { SimEvent } from '../src/sim/events';
import { setSliderLaw, toggleSwitchLaw } from '../src/sim/laws';
import { addStar, createWorld, type World } from '../src/sim/world';
import type { Planet } from '../src/sim/planets';
import { deserialize, serialize } from '../src/save/serialize';

const defs = achievementsJson as AchievementDef[];
const ev = (type: string, extra: Record<string, unknown> = {}, year = 0) =>
  ({ type, year, ...extra }) as SimEvent;

function setup() {
  const world = createWorld(base, 1);
  const rules = withLaws(base, world.laws, world.gas);
  const tracker = new AchievementTracker(defs, {
    count: (n) => countOf(world, n),
    state: (n) => stateOf(world, n, base.laws),
  });
  const got = (id: string) => tracker.isUnlocked(id);
  return { world, rules, tracker, got };
}

describe('condiciones nuevas', () => {
  it('`state` mira el estado en el momento del evento', () => {
    const cond = { event: 'star_born', state: { 'law:gravity': { lte: 0.5 } } };
    expect(matchesEvent(cond, ev('star_born'), () => 0.5)).toBe(true);
    expect(matchesEvent(cond, ev('star_born'), () => 1)).toBe(false);
    expect(matchesEvent(cond, ev('star_born'))).toBe(false);
  });

  it('la clave de las condiciones de antes no cambia (las partidas guardadas la reconocen)', () => {
    expect(leafKey({ event: 'a', where: { z: 6 } })).toBe('["a",{"z":6}]');
    expect(leafKey({ event: 'a', state: { x: 1 } })).not.toBe(leafKey({ event: 'a' }));
  });

  it('`distinct` cuenta valores distintos, y se guardan', () => {
    const { tracker, got } = setup();
    for (let z = 1; z <= 29; z++) tracker.onEvent(ev('element_read', { z }));
    tracker.onEvent(ev('element_read', { z: 5 }));
    expect(got('cronista')).toBe(false);
    const again = new AchievementTracker(defs, { count: () => 0, state: () => 0 });
    again.restore(tracker.toState());
    again.onEvent(ev('element_read', { z: 30 }));
    expect(again.isUnlocked('cronista')).toBe(true);
  });
});

describe('estados y recuentos', () => {
  it('leyes, cuánto llevan sin cambiar y si hay alguna alterada', () => {
    const world = createWorld(base, 1);
    const rules = withLaws(base, world.laws, world.gas);
    world.year = 5e8;
    expect(stateOf(world, 'law:gravity')).toBe(1);
    expect(stateOf(world, 'law:chaos')).toBe(0);
    expect(stateOf(world, 'law_held:gravity')).toBe(5e8);
    expect(stateOf(world, 'laws_altered', base.laws)).toBe(0);
    setSliderLaw(world, rules, 'gravity', 2);
    world.year = 7e8;
    expect(stateOf(world, 'law_held:gravity')).toBe(2e8);
    expect(stateOf(world, 'laws_altered', base.laws)).toBe(1);
    expect(stateOf(world, 'count:bodies_created')).toBe(0);
  });

  it('el año del último cambio de cada ley se guarda con la partida', () => {
    const world = createWorld(base, 1);
    world.year = 3e6;
    toggleSwitchLaw(world, 'chaos');
    const empty = new AchievementTracker([], { count: () => 0, state: () => 0 }).toState();
    const back = deserialize(serialize(world, empty, 0), base)!.world;
    expect(back.lawSince).toEqual({ chaos: 3e6 });
  });

  function solar(world: World, classes: string[]) {
    const sun = addStar(world, { mass: 1, x: 5, y: 5 }, base);
    classes.forEach((cls, i) => {
      world.planets.push({ id: i + 1, hostId: sun.id, cls, distance: i + 1 } as unknown as Planet);
    });
  }

  it('un sistema como el nuestro: cuatro rocosos y luego cuatro gigantes, ni uno más', () => {
    const r = 'rocky';
    const g = 'giant';
    const a = createWorld(base, 1);
    solar(a, [r, r, r, r, g, g, g, g]);
    expect(solarSystems(a)).toBe(1);
    const b = createWorld(base, 1);
    solar(b, [r, r, r, g, r, g, g, g]);
    expect(solarSystems(b)).toBe(0);
    const c = createWorld(base, 1);
    solar(c, [r, r, r, r, g, g, g, g, g]);
    expect(solarSystems(c)).toBe(0);
  });
});

describe('G · Científico loco', () => {
  it('Gravedad doble y Universo oscuro: 1.000 millones de años con la ley puesta', () => {
    const { world, rules, tracker, got } = setup();
    setSliderLaw(world, rules, 'gravity', 2);
    setSliderLaw(world, rules, 'fusion', 0);
    world.year = 9e8;
    tracker.check(world.year);
    expect(got('gravedad_doble')).toBe(false);
    world.year = 1e9;
    tracker.check(world.year);
    expect(got('gravedad_doble')).toBe(true);
    expect(got('universo_oscuro')).toBe(true);
  });

  it('Universo perezoso: la estrella tiene que nacer con la gravedad ya a la mitad', () => {
    const { world, rules, tracker, got } = setup();
    tracker.onEvent(ev('star_born', { mass: 1 }));
    setSliderLaw(world, rules, 'gravity', 0.5);
    tracker.check();
    expect(got('universo_perezoso')).toBe(false);
    tracker.onEvent(ev('star_born', { mass: 1 }));
    expect(got('universo_perezoso')).toBe(true);
  });

  it('Ajuste fino: vida con alguna ley alterada', () => {
    const { world, rules, tracker, got } = setup();
    tracker.onEvent(ev('life_started'));
    expect(got('ajuste_fino')).toBe(false);
    setSliderLaw(world, rules, 'lifeEase', 1.5);
    tracker.onEvent(ev('life_started'));
    expect(got('ajuste_fino')).toBe(true);
  });

  it('Primordial: CNO con la metalicidad inicial a cero; con metales no vale', () => {
    const { world, rules, tracker, got } = setup();
    for (const z of [6, 7, 8]) tracker.onEvent(ev('element_discovered', { z }));
    expect(got('primordial')).toBe(true);
    const other = setup();
    setSliderLaw(other.world, other.rules, 'initialMetallicity', 0.5);
    for (const z of [6, 7, 8]) other.tracker.onEvent(ev('element_discovered', { z }));
    expect(other.got('primordial')).toBe(false);
    expect(world.laws).toBe(rules.laws);
  });

  it('Modo caos: 1.000 millones de años en caos con una civilización viva', () => {
    const { world, tracker, got } = setup();
    toggleSwitchLaw(world, 'chaos');
    world.year = 1e9;
    tracker.check(world.year);
    expect(got('modo_caos')).toBe(false);
    world.civs.push({ id: 1, systems: [] } as unknown as World['civs'][number]);
    tracker.check(world.year);
    expect(got('modo_caos')).toBe(true);
  });

  it('los de la categoría G nunca llevan asterisco', () => {
    const { world, rules, tracker } = setup();
    const t = new AchievementTracker(defs, {
      count: (n) => countOf(world, n),
      state: (n) => stateOf(world, n, base.laws),
      lawsAltered: () => true,
    });
    setSliderLaw(world, rules, 'gravity', 0.5);
    t.onEvent(ev('star_born', { mass: 1 }));
    expect(t.unlockOf('universo_perezoso')?.altered).toBe(false);
    expect(tracker).toBeDefined();
  });
});

describe('H · Retos y comunidad', () => {
  it('Alquimista veloz: oro antes del año 3.000 millones', () => {
    const late = setup();
    late.tracker.onEvent(ev('element_discovered', { z: 79 }, 3e9));
    expect(late.got('alquimista_veloz')).toBe(false);
    const fast = setup();
    fast.tracker.onEvent(ev('element_discovered', { z: 79 }, 2.9e9));
    expect(fast.got('alquimista_veloz')).toBe(true);
  });

  it('Ahorrador: CNO habiendo una sola estrella en el universo', () => {
    const one = setup();
    addStar(one.world, { mass: 6, x: 5, y: 5 }, base);
    for (const z of [6, 7, 8]) one.tracker.onEvent(ev('element_discovered', { z }));
    expect(one.got('ahorrador')).toBe(true);
    const two = setup();
    addStar(two.world, { mass: 6, x: 5, y: 5 }, base);
    addStar(two.world, { mass: 1, x: 9, y: 5 }, base);
    for (const z of [6, 7, 8]) two.tracker.onEvent(ev('element_discovered', { z }));
    expect(two.got('ahorrador')).toBe(false);
  });

  it('Arquitecto, Fan y Maestro de retos con sus eventos', () => {
    const { tracker, got } = setup();
    tracker.onEvent(ev('scenario_shared'));
    tracker.onEvent(ev('scenario_opened'));
    tracker.onEvent(ev('challenge_won', { allBuiltin: false }));
    expect([got('arquitecto'), got('fan'), got('maestro_de_retos')]).toEqual([true, true, false]);
    tracker.onEvent(ev('challenge_won', { allBuiltin: true }));
    expect(got('maestro_de_retos')).toBe(true);
  });

  it('El de verdad: un sistema como el Sistema Solar', () => {
    const { tracker, got } = setup();
    expect(got('el_de_verdad')).toBe(false);
    expect(tracker.defs.find((d) => d.id === 'el_de_verdad')!.when).toEqual({
      count: 'solar_systems',
      gte: 1,
    });
  });
});

describe('los 13 nuevos (data/achievements.json)', () => {
  const g = defs.filter((d) => d.category === 'G');
  const h = defs.filter((d) => d.category === 'H');

  it('seis de G y siete de H, con sus puntos del GDD', () => {
    expect(g.map((d) => d.points)).toEqual([2, 1, 1, 3, 2, 2]);
    expect(h.map((d) => d.points)).toEqual([3, 2, 3, 1, 1, 1, 3]);
    for (const d of [...g, ...h]) {
      expect(d.hint.length, d.id).toBeGreaterThan(5);
      expect((d.how ?? '').length, d.id).toBeGreaterThan(5);
    }
  });
});
