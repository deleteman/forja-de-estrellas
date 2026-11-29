import { beforeEach, describe, expect, it } from 'vitest';
import { rules } from '../src/rules/config';
import { lightYearsBetween, memberSeparationAU } from '../src/rules/distance';
import { formatAU, formatLightYears } from '../src/render/format';
import { powersIn } from '../src/input/powers/registry';
import {
  clearRuler,
  distanceText,
  measuredBodies,
  ruler,
  rulerMeasure,
  RULER_SNAP_PX,
} from '../src/input/powers/ruler';
import type { PowerEnv } from '../src/input/powers/types';
import { bindStars } from '../src/sim/multiples';
import { memberOf, systemOf } from '../src/sim/starSystems';
import { addStar, createWorld, removeBody, type World } from '../src/sim/world';

function envOf(world: World, cellPx = 4, notes: string[] = []): PowerEnv {
  return {
    world,
    rules,
    cellPx: () => cellPx,
    notify: (t: string) => notes.push(t),
  } as unknown as PowerEnv;
}

beforeEach(() => clearRuler());

describe('Distancia en años luz', () => {
  it('dos cuerpos a 10 celdas dan 10 × lightYearsPerCell', () => {
    expect(lightYearsBetween(0, 0, 6, 8, rules)).toBeCloseTo(10 * rules.map.lightYearsPerCell, 9);
  });

  it('la escala es de 10 años luz por celda: la supernova es peligrosa a 30', () => {
    expect(rules.map.lightYearsPerCell).toBe(10);
    expect(rules.life.supernovaDangerCells * rules.map.lightYearsPerCell).toBe(30);
  });

  it('un decimal por debajo de 100 y ninguno por encima', () => {
    expect(formatLightYears(12.44)).toBe('12,4 años luz');
    expect(formatLightYears(99.9)).toBe('99,9 años luz');
    expect(formatLightYears(99.96)).toBe('100 años luz');
    expect(formatLightYears(123.6)).toBe('124 años luz');
    expect(formatLightYears(4321)).toBe('4.321 años luz');
    expect(formatLightYears(1)).toBe('1,0 año luz');
  });

  it('en un sistema manda la separación del de fuera', () => {
    expect(memberSeparationAU({ level: 0, sepAU: 2 }, { level: 0, sepAU: 2 })).toBe(2);
    expect(memberSeparationAU({ level: 0, sepAU: 2 }, { level: 1, sepAU: 40 })).toBe(40);
  });
});

describe('Regla', () => {
  it('es un poder de la pestaña Info', () => {
    expect(powersIn('info')).toContain(ruler);
  });

  it('primer toque marca el origen, el segundo el destino y el tercero empieza otra', () => {
    const world = createWorld(rules);
    const a = addStar(world, { mass: 1, x: 10, y: 10 }, rules);
    const b = addStar(world, { mass: 1, x: 40, y: 10 }, rules);
    const c = addStar(world, { mass: 1, x: 40, y: 40 }, rules);
    const env = envOf(world);
    ruler.tapBody!(env, a);
    expect(rulerMeasure()).toEqual({ from: a.id, to: null });
    ruler.tapBody!(env, a);
    expect(rulerMeasure()).toEqual({ from: a.id, to: null });
    ruler.tapBody!(env, b);
    expect(rulerMeasure()).toEqual({ from: a.id, to: b.id });
    expect(distanceText(world, rules, a, b)).toBe(
      formatLightYears(30 * rules.map.lightYearsPerCell),
    );
    ruler.tapBody!(env, c);
    expect(rulerMeasure()).toEqual({ from: c.id, to: null });
  });

  it('tocar el vacío no marca nada; cerca de un cuerpo, el imán lo lleva a él', () => {
    const world = createWorld(rules);
    const a = addStar(world, { mass: 1, x: 10, y: 10 }, rules);
    const notes: string[] = [];
    const env = envOf(world, 4, notes);
    ruler.tapEmpty!(env, 50, 50);
    expect(rulerMeasure()).toEqual({ from: null, to: null });
    expect(notes).toHaveLength(1);
    const near = (RULER_SNAP_PX / 4) * 0.9;
    ruler.tapEmpty!(env, 10 + near, 10);
    expect(rulerMeasure().from).toBe(a.id);
  });

  it('la medida se borra si un cuerpo desaparece', () => {
    const world = createWorld(rules);
    const a = addStar(world, { mass: 1, x: 10, y: 10 }, rules);
    const b = addStar(world, { mass: 1, x: 20, y: 10 }, rules);
    const env = envOf(world);
    ruler.tapBody!(env, a);
    ruler.tapBody!(env, b);
    removeBody(world, b.id);
    expect(measuredBodies(world, rulerMeasure())).toEqual({ from: null, to: null });
    expect(rulerMeasure()).toEqual({ from: null, to: null });
  });

  it('dos estrellas del mismo sistema dan su separación en UA, no las celdas', () => {
    const world = createWorld(rules);
    const a = addStar(world, { mass: 1, x: 30, y: 30 }, rules);
    const b = addStar(world, { mass: 0.8, x: 35, y: 30 }, rules);
    expect(bindStars(world, rules, a, b)).not.toBe('too_far');
    const sys = systemOf(world, a)!;
    const sep = memberSeparationAU(memberOf(sys, a.id)!, memberOf(sys, b.id)!);
    expect(distanceText(world, rules, a, b)).toBe(formatAU(sep));
  });
});
