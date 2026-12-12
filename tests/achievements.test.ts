import { describe, expect, it } from 'vitest';
import achievementsJson from '../data/achievements.json';
import { compare, evaluate, matchesEvent, type Condition } from '../src/achievements/conditions';
import { AchievementTracker, type AchievementDef } from '../src/achievements/tracker';
import type { SimEvent } from '../src/sim/events';
import { rules } from '../src/rules/config';
import { stateOf } from '../src/sim/counts';
import { createWorld } from '../src/sim/world';

const defs = achievementsJson as AchievementDef[];

function ctx(opts: {
  seen?: string[];
  counts?: Record<string, number>;
  state?: Record<string, number>;
}) {
  return {
    seen: (c: { event: string }) => (opts.seen ?? []).includes(c.event),
    years: () => [],
    count: (n: string) => opts.counts?.[n] ?? 0,
    state: (n: string) => opts.state?.[n] ?? 0,
  };
}

describe('comparaciones', () => {
  it('gte, gt, lte, lt, eq y ne', () => {
    expect(compare(8, { gte: 8 })).toBe(true);
    expect(compare(8, { gt: 8 })).toBe(false);
    expect(compare(1, { gte: 0.9, lte: 1.1 })).toBe(true);
    expect(compare(1.2, { gte: 0.9, lte: 1.1 })).toBe(false);
    expect(compare(3, { lt: 4 })).toBe(true);
    expect(compare('a', { eq: 'a' })).toBe(true);
    expect(compare('a', { ne: 'a' })).toBe(false);
    expect(compare(undefined, { gte: 1 })).toBe(false);
  });
});

describe('forma event', () => {
  const born: SimEvent = { type: 'star_born', year: 0, mass: 12, starType: 'blue_giant' };

  it('coincide por tipo de evento', () => {
    expect(matchesEvent({ event: 'star_born' }, born)).toBe(true);
    expect(matchesEvent({ event: 'supernova' }, born)).toBe(false);
  });

  it('filtra con comparaciones y con igualdad', () => {
    expect(matchesEvent({ event: 'star_born', where: { mass: { gt: 8 } } }, born)).toBe(true);
    expect(matchesEvent({ event: 'star_born', where: { mass: { lt: 8 } } }, born)).toBe(false);
    expect(matchesEvent({ event: 'star_born', where: { starType: 'blue_giant' } }, born)).toBe(
      true,
    );
    expect(matchesEvent({ event: 'star_born', where: { starType: 'red_dwarf' } }, born)).toBe(
      false,
    );
  });

  it('se evalúa contra lo ya visto', () => {
    expect(evaluate({ event: 'star_born' }, ctx({ seen: ['star_born'] }))).toBe(true);
    expect(evaluate({ event: 'star_born' }, ctx({}))).toBe(false);
  });
});

describe('formas count y state', () => {
  it('count compara un recuento del estado', () => {
    const cond: Condition = { count: 'stars_alive', gte: 10 };
    expect(evaluate(cond, ctx({ counts: { stars_alive: 10 } }))).toBe(true);
    expect(evaluate(cond, ctx({ counts: { stars_alive: 9 } }))).toBe(false);
  });

  it('state compara un valor del estado', () => {
    const cond: Condition = { state: 'year', gte: 1e9 };
    expect(evaluate(cond, ctx({ state: { year: 1e9 } }))).toBe(true);
    expect(evaluate(cond, ctx({ state: { year: 9e8 } }))).toBe(false);
  });

  it('all y any combinan condiciones', () => {
    const all: Condition = { all: [{ event: 'a' }, { state: 'year', gte: 5 }] };
    const any: Condition = { any: [{ event: 'a' }, { state: 'year', gte: 5 }] };
    const c = ctx({ seen: ['a'], state: { year: 1 } });
    expect(evaluate(all, c)).toBe(false);
    expect(evaluate(any, c)).toBe(true);
  });
});

describe('logros A sobre diarios sintéticos', () => {
  const normalWorld = createWorld(rules, 1);
  function tracker(state: { stars: number; year: number }) {
    return new AchievementTracker(defs, {
      count: (n) => (n === 'stars_alive' ? state.stars : 0),
      // Las leyes son las normales de un universo nuevo (los logros G las miran).
      state: (n) => (n === 'year' ? state.year : stateOf(normalWorld, n, rules.laws)),
    });
  }
  const born = (mass: number, starType: string, year = 0): SimEvent => ({
    type: 'star_born',
    year,
    mass,
    starType,
  });

  it('hay 8 logros de la categoría A', () => {
    expect(defs.filter((d) => d.category === 'A')).toHaveLength(8);
  });

  it('una estrella tipo Sol de 1 sol da Hágase la luz y Como en casa', () => {
    const t = tracker({ stars: 1, year: 0 });
    const ids = t.onEvent(born(1, 'sunlike')).map((u) => u.def.id);
    expect(ids).toEqual(expect.arrayContaining(['hagase_la_luz', 'como_en_casa']));
    expect(ids).not.toContain('gigante_azul');
    expect(t.hasReward('power:push')).toBe(true);
  });

  it('una enana marrón da Casi, casi pero no Hágase la luz', () => {
    const t = tracker({ stars: 0, year: 0 });
    const ids = t.onEvent(born(0.05, 'brown_dwarf')).map((u) => u.def.id);
    expect(ids).toEqual(['casi_casi']);
    expect(t.hasReward('power:push')).toBe(false);
  });

  it('enana roja y gigante azul', () => {
    const t = tracker({ stars: 2, year: 0 });
    expect(t.onEvent(born(0.2, 'red_dwarf')).map((u) => u.def.id)).toContain('pequena_pero_matona');
    expect(t.onEvent(born(9, 'blue_giant')).map((u) => u.def.id)).toContain('gigante_azul');
  });

  it('alimentar una estrella hasta más de 8 soles da Gigante azul', () => {
    const t = tracker({ stars: 1, year: 0 });
    const grew: SimEvent = {
      type: 'star_grew',
      year: 0,
      mass: 9,
      starType: 'blue_giant',
      fromType: 'white',
    };
    expect(t.onEvent(grew).map((u) => u.def.id)).toContain('gigante_azul');
  });

  it('encender una enana marrón alimentándola da Hágase la luz', () => {
    const t = tracker({ stars: 1, year: 0 });
    const grew: SimEvent = {
      type: 'star_grew',
      year: 0,
      mass: 0.1,
      starType: 'red_dwarf',
      fromType: 'brown_dwarf',
    };
    const ids = t.onEvent(grew).map((u) => u.def.id);
    expect(ids).toEqual(expect.arrayContaining(['hagase_la_luz', 'pequena_pero_matona']));
  });

  it('Bautizo al nombrar una estrella', () => {
    const t = tracker({ stars: 0, year: 0 });
    expect(t.onEvent({ type: 'star_named', year: 5, name: 'Pepinus' })[0]?.def.id).toBe('bautizo');
  });

  it('Paciencia cósmica y Familia numerosa salen del estado', () => {
    const state = { stars: 9, year: 999_000_000 };
    const t = tracker(state);
    expect(t.check()).toHaveLength(0);
    state.stars = 10;
    state.year = 1_000_000_000;
    const ids = t.check().map((u) => u.def.id);
    expect(ids).toEqual(expect.arrayContaining(['paciencia_cosmica', 'familia_numerosa']));
  });

  it('cada logro se consigue una sola vez y suma sus puntos', () => {
    const t = tracker({ stars: 1, year: 0 });
    t.onEvent(born(1, 'sunlike'));
    expect(t.onEvent(born(1, 'sunlike'))).toHaveLength(0);
    expect(t.points).toBe(2);
  });
});

describe('identidad de los logros', () => {
  it('no hay dos logros con el mismo id ni con el mismo nombre', () => {
    const defs = achievementsJson as Array<{ id: string; name: string }>;
    const ids = defs.map((d) => d.id);
    const names = defs.map((d) => d.name);
    expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([]);
    expect(names.filter((n, i) => names.indexOf(n) !== i)).toEqual([]);
  });

  // Regla del diseñador (12 dic): ningún logro sin lección, nunca.
  it('todo logro tiene su lección, en una línea y con lo que la fuente sabe escribir', () => {
    const defs = achievementsJson as Array<{ id: string; lesson: string }>;
    expect(defs.filter((d) => d.lesson.trim() === '').map((d) => d.id)).toEqual([]);
    expect(defs.filter((d) => /[;×\n]/.test(d.lesson)).map((d) => d.id)).toEqual([]);
  });
});
