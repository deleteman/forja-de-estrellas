// Borrar cuerpo: la estrella se deshace en gas (la masa se conserva), el agujero negro se evapora
// y los planetas sin estrella salen despedidos.
import { describe, expect, it } from 'vitest';
import { eraseBody as erasePower } from '../src/input/powers/eraseBody';
import type { PowerEnv } from '../src/input/powers/types';
import { rules } from '../src/rules/config';
import { COMPOSITION_LENGTH } from '../src/rules/groups';
import { stageIndex } from '../src/rules/life';
import type { Body } from '../src/sim/bodies';
import { createCiv } from '../src/sim/civ';
import { eraseBody, erasePlanet } from '../src/sim/erase';
import type { SimEvent } from '../src/sim/events';
import { metallicity, totalGas } from '../src/sim/gas';
import { startLife, updateLife } from '../src/sim/life';
import { formPlanets, type Planet } from '../src/sim/planets';
import {
  addStar,
  createWorld,
  drainEvents,
  elementCount,
  totalMass,
  type World,
} from '../src/sim/world';

function star(world: World, mass = 1, metal = 0.1): Body {
  const composition = new Array<number>(COMPOSITION_LENGTH).fill(0);
  composition[0] = 75 * (1 - metal);
  composition[1] = 25 * (1 - metal);
  composition[3] = 100 * metal * 0.5;
  composition[4] = 100 * metal * 0.5;
  return addStar(world, { mass, x: 40, y: 30, composition }, rules);
}

function withPlanets(world: World, host: Body, n: number): Planet[] {
  const ps = formPlanets(world, rules, host, n);
  drainEvents(world);
  return ps;
}

const find = (events: SimEvent[], type: string) => events.find((e) => e.type === type);

describe('borrar una estrella', () => {
  it('se deshace en gas a su alrededor y la masa del universo se conserva', () => {
    expect(rules.powers.eraseRadius).toBe(3);
    const world = createWorld(rules, 1);
    const s = star(world, 2);
    const before = totalMass(world, rules);
    eraseBody(world, rules, s);
    expect(world.bodies).toHaveLength(0);
    expect(totalMass(world, rules)).toBeCloseTo(before, 4);
    expect(totalGas(world.gas) * rules.gas.gasToSolar).toBeCloseTo(2, 4);
    expect(find(drainEvents(world), 'star_erased')).toMatchObject({ id: s.id, mass: 2 });
  });

  it('el gas tiene la composición de la estrella y no fabrica elementos nuevos', () => {
    const world = createWorld(rules, 1);
    const s = star(world, 1, 0.1);
    const elements = elementCount(world);
    eraseBody(world, rules, s);
    const center = 30 * world.gas.cols + 40;
    expect(metallicity(world.gas, center)).toBeCloseTo(0.1, 3);
    expect(elementCount(world)).toBe(elements);
    expect(drainEvents(world).map((e) => e.type)).not.toContain('element_discovered');
  });

  it('una estrella sin composición guardada deja gas primordial', () => {
    const world = createWorld(rules, 1);
    const s = addStar(world, { mass: 1, x: 40, y: 30 }, rules);
    s.composition = [];
    eraseBody(world, rules, s);
    expect(totalGas(world.gas) * rules.gas.gasToSolar).toBeCloseTo(1, 4);
  });

  it('una enana blanca también se deshace en gas', () => {
    const world = createWorld(rules, 1);
    const wd = addStar(world, { mass: 0.6, x: 40, y: 30, phase: 'white_dwarf' }, rules);
    eraseBody(world, rules, wd);
    expect(totalGas(world.gas) * rules.gas.gasToSolar).toBeCloseTo(0.6, 4);
  });

  it('sus planetas salen despedidos y su vida acaba con causa host_erased', () => {
    const world = createWorld(rules, 1);
    const s = star(world);
    const [p, q] = withPlanets(world, s, 2);
    startLife(world, p!, s);
    createCiv(world, rules, p!, s);
    drainEvents(world);
    eraseBody(world, rules, s);
    const events = drainEvents(world);
    const ejected = events.filter((e) => e.type === 'planet_ejected');
    expect(ejected.map((e) => e.id).sort()).toEqual([p!.id, q!.id].sort());
    expect(ejected.every((e) => e.cause === 'host_erased')).toBe(true);
    expect(world.planets).toEqual([]);
    world.year += 1e4;
    updateLife(world, rules, 1e4);
    const later = drainEvents(world);
    expect(find(later, 'life_ended')).toMatchObject({ cause: 'host_erased' });
    expect(find(later, 'civ_died')).toMatchObject({ cause: 'host_erased' });
  });
});

describe('borrar un agujero negro', () => {
  it('se evapora sin dejar gas: lo que se tragó no vuelve', () => {
    const world = createWorld(rules, 1);
    const bh = addStar(world, { mass: 10, x: 40, y: 30, phase: 'black_hole' }, rules);
    eraseBody(world, rules, bh);
    expect(world.bodies).toHaveLength(0);
    expect(totalGas(world.gas)).toBe(0);
    expect(find(drainEvents(world), 'black_hole_evaporated')).toMatchObject({
      id: bh.id,
      mass: 10,
    });
  });

  it('si tenía planetas (colapso directo), salen despedidos', () => {
    const world = createWorld(rules, 1);
    const s = star(world, 50);
    withPlanets(world, s, 2);
    s.phase = 'black_hole';
    eraseBody(world, rules, s);
    const events = drainEvents(world);
    expect(find(events, 'black_hole_evaporated')).toMatchObject({ planets: 2 });
    expect(events.filter((e) => e.type === 'planet_ejected')).toHaveLength(2);
  });
});

describe('borrar un planeta', () => {
  it('se deshace con causa erased, y su vida con él', () => {
    const world = createWorld(rules, 1);
    const s = star(world);
    const [p, q] = withPlanets(world, s, 2);
    startLife(world, p!, s);
    drainEvents(world);
    erasePlanet(world, p!);
    expect(world.planets).toEqual([q]);
    expect(find(drainEvents(world), 'planet_destroyed')).toMatchObject({
      id: p!.id,
      cause: 'erased',
      hasLife: true,
    });
    world.year += 1e4;
    updateLife(world, rules, 1e4);
    expect(find(drainEvents(world), 'life_ended')).toMatchObject({ cause: 'erased' });
  });
});

describe('el poder', () => {
  function env(world: World, answer: boolean) {
    const said: string[] = [];
    const asked: string[] = [];
    const e = {
      world,
      rules,
      notify: (t: string) => said.push(t),
      confirm: (t: string) => {
        asked.push(t);
        return answer;
      },
    } as unknown as PowerEnv;
    return { e, said, asked };
  }

  it('está en Destruir y no necesita logro', () => {
    expect(erasePower.category).toBe('destroy');
    expect(erasePower.requires).toBeUndefined();
  });

  it('pregunta antes de borrar la estrella de una civilización interestelar; con «no», no hace nada', () => {
    const world = createWorld(rules, 1);
    const s = star(world);
    const [p] = withPlanets(world, s, 1);
    startLife(world, p!, s);
    const civ = createCiv(world, rules, p!, s)!;
    civ.stage = stageIndex('interstellar', rules);
    const { e, asked } = env(world, false);
    erasePower.tapBody!(e, s);
    expect(asked).toHaveLength(1);
    expect(world.bodies).toContain(s);
  });

  it('borra una estrella cualquiera y avisa', () => {
    const world = createWorld(rules, 1);
    const s = star(world);
    const { e, said, asked } = env(world, true);
    erasePower.tapBody!(e, s);
    expect(world.bodies).toHaveLength(0);
    expect(asked).toHaveLength(0);
    expect(said).toEqual(['Se deshace en gas']);
  });
});
