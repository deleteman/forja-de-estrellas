// El diario dice dónde y cómo pasó cada cosa, y tocar una entrada lleva a lo que nombra: la ficha
// del planeta en su sistema, la vista del sistema, la estrella o el punto del mapa.
import { describe, expect, it } from 'vitest';
import { journalText } from '../src/journal/text';
import { rules } from '../src/rules/config';
import { COMPOSITION_LENGTH } from '../src/rules/groups';
import { diaryTarget } from '../src/render/screens/diaryTarget';
import type { Body } from '../src/sim/bodies';
import { createCiv } from '../src/sim/civ';
import type { SimEvent } from '../src/sim/events';
import { colonize, war } from '../src/sim/expansion';
import { startLife } from '../src/sim/life';
import { formPlanets, type Planet } from '../src/sim/planets';
import { addStar, createWorld, drainEvents, type World } from '../src/sim/world';

const ev = (type: string, data: Record<string, unknown> = {}): SimEvent => ({
  type,
  year: 0,
  ...data,
});

function star(world: World, x: number, name: string): Body {
  const composition = new Array<number>(COMPOSITION_LENGTH).fill(0);
  composition[0] = 70;
  const s = addStar(world, { mass: 1, x, y: 30, composition }, rules);
  s.name = name;
  return s;
}

function planetsOf(world: World, s: Body, n: number): Planet[] {
  return formPlanets(world, rules, s, n);
}

describe('diario: textos con sitio y forma', () => {
  it('colonizar un sistema dice qué planeta y qué sistema', () => {
    const world = createWorld(rules, 3);
    const home = star(world, 20, 'Sol');
    const far = star(world, 60, 'Vega');
    const [p] = planetsOf(world, home, 1);
    const [q] = planetsOf(world, far, 1);
    p!.name = 'Tera';
    q!.name = 'Kepa';
    startLife(world, p!, home);
    const civ = createCiv(world, rules, p!, home)!;
    civ.name = 'Kanos';
    drainEvents(world);
    colonize(world, civ, q!, far, 'system');
    const e = drainEvents(world).find((x) => x.type === 'civ_claimed')!;
    expect(e).toMatchObject({ star: 'Vega', planet: 'Kepa', how: 'colony' });
    expect(journalText(e, rules, world)).toBe('Kanos coloniza Kepa y se queda el sistema Vega');
    colonize(world, civ, planetsOf(world, far, 1)[0]!, far, 'planet');
    const inside = drainEvents(world).find((x) => x.type === 'civ_claimed')!;
    expect(journalText(inside, rules, world)).toMatch(/^Kanos funda una colonia en .+ \(Vega\)$/);
  });

  it('reclamar un sistema con vida propia lo dice', () => {
    const e = ev('civ_claimed', { kind: 'system', how: 'native', name: 'Kanos', star: 'Vega' });
    expect(journalText(e, rules)).toBe('Kanos reclama el sistema Vega, que ya tenía vida propia');
  });

  it('una guerra dice quién gana, a quién y por qué sistema', () => {
    const world = createWorld(rules, 3);
    const s = star(world, 20, 'Sol');
    const [p, q] = planetsOf(world, s, 2);
    startLife(world, p!, s);
    startLife(world, q!, s);
    const a = createCiv(world, rules, p!, s)!;
    const b = createCiv(world, rules, q!, s)!;
    drainEvents(world);
    const winner = war(world, rules, a, b, s.id, 'interstellar');
    const loser = winner === a ? b : a;
    const e = drainEvents(world).find((x) => x.type === 'war')!;
    expect(journalText(e, rules, world)).toBe(
      `${winner.name} gana a ${loser.name} la guerra por el sistema Sol`,
    );
  });

  it('las entradas viejas sin nombres los sacan de sus ids', () => {
    const world = createWorld(rules, 3);
    const s = star(world, 20, 'Sol');
    const old = ev('war', {
      kind: 'neighbors',
      names: ['Kanos', 'Ria'],
      attackerId: 1,
      defenderId: 2,
      winnerId: 2,
      loserId: 1,
      starId: s.id,
    });
    expect(journalText(old, rules, world)).toBe('Guerra entre vecinas en Sol: Ria vence a Kanos');
    // Si la estrella ya no existe, se dice así.
    expect(journalText({ ...old, starId: 999 }, rules, world)).toContain('un sistema perdido');
  });

  it('el motivo se añade si se sabe y no se dice si no', () => {
    expect(journalText(ev('civ_died', { name: 'Kanos', cause: 'plague' }), rules)).toBe(
      'Desaparece Kanos: una plaga',
    );
    expect(journalText(ev('civ_died', { name: 'Kanos' }), rules)).toBe('Desaparece Kanos');
    // La Pandemia del mapa no se confunde con la Plaga de la superficie.
    expect(journalText(ev('civ_died', { name: 'Kanos', cause: 'pandemic' }), rules)).toBe(
      'Desaparece Kanos: una pandemia',
    );
    expect(journalText(ev('plague', { name: 'Kanos' }), rules)).toBe('Pandemia en Kanos');
  });
});

describe('diario: adónde lleva cada entrada', () => {
  function scene() {
    const world = createWorld(rules, 3);
    const s = star(world, 20, 'Sol');
    const [p] = planetsOf(world, s, 1);
    startLife(world, p!, s);
    const civ = createCiv(world, rules, p!, s)!;
    drainEvents(world);
    return { world, s, p: p!, civ };
  }

  it('lo que nombra un planeta abre su ficha en el sistema', () => {
    const { world, s, p } = scene();
    const planet = { kind: 'planet', planetId: p.id, hostId: s.id };
    expect(diaryTarget(world, ev('civ_claimed', { planetId: p.id, starId: s.id }))).toEqual(planet);
    expect(diaryTarget(world, ev('life_started', { id: p.id, hostId: s.id }))).toEqual(planet);
    expect(diaryTarget(world, ev('planet_impact', { targetId: p.id, hostId: s.id }))).toEqual(
      planet,
    );
  });

  it('un sistema sin planeta (o con el planeta ya perdido) abre la vista del sistema', () => {
    const { world, s } = scene();
    const system = { kind: 'system', starId: s.id };
    expect(diaryTarget(world, ev('civ_claimed', { planetId: null, starId: s.id }))).toEqual(system);
    expect(diaryTarget(world, ev('planet_destroyed', { id: 999, hostId: s.id }))).toEqual(system);
    expect(diaryTarget(world, ev('war', { starId: s.id }))).toEqual(system);
  });

  it('una civilización lleva a su planeta natal', () => {
    const { world, s, p, civ } = scene();
    expect(diaryTarget(world, ev('plague', { civId: civ.id }))).toEqual({
      kind: 'planet',
      planetId: p.id,
      hostId: s.id,
    });
    expect(diaryTarget(world, ev('civ_named', { id: civ.id }))).toMatchObject({ kind: 'planet' });
  });

  it('una estrella lleva a la estrella; lo que ya no existe, al punto del mapa', () => {
    const { world, s } = scene();
    expect(diaryTarget(world, ev('supernova', { id: s.id, x: 1, y: 2 }))).toEqual({
      kind: 'star',
      starId: s.id,
    });
    expect(diaryTarget(world, ev('supernova', { id: 999, x: 1, y: 2 }))).toEqual({
      kind: 'point',
      x: 1,
      y: 2,
    });
    expect(diaryTarget(world, ev('grb_fired'))).toBeNull();
  });
});
