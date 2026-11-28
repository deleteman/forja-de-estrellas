// La vista de sistema: los planetas de muy cerca no giran tan deprisa que no se puedan tocar, y un
// cambio de velocidad (migrar, Órbita, la estrella pierde masa) no hace saltar al planeta.
import { describe, expect, it } from 'vitest';
import { rules } from '../src/rules/config';
import { OrbitPhases } from '../src/render/orbitPhases';
import {
  orbitTurnsPerSecond,
  planetAngle,
  type SystemFrame,
} from '../src/render/systemGeometry';
import type { Planet } from '../src/sim/planets';

const planet = (distance: number, id = 1) => ({ id, hostId: 1, distance, angle: 0 }) as Planet;
const frame = (extra: Partial<SystemFrame> = {}): SystemFrame => ({
  cx: 0,
  cy: 0,
  rMin: 10,
  rMax: 80,
  scale: 1,
  mass: 1,
  ...extra,
});
const MAX = rules.planets.orbit.maxTurnsPerSecond;

/** Diferencia entre dos ángulos, por el camino corto. */
const gap = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

describe('tope de velocidad de las órbitas en la vista', () => {
  it('pegado a la estrella no pasa de planets.orbit.maxTurnsPerSecond', () => {
    for (const d of [0.001, 0.05, 0.1, rules.planets.innerAU]) {
      expect(orbitTurnsPerSecond(planet(d), frame(), rules)).toBeLessThanOrEqual(MAX);
    }
    expect(orbitTurnsPerSecond(planet(0.01), frame(), rules)).toBe(MAX);
  });

  it('el tope sale de rules.json', () => {
    const slow = {
      ...rules,
      planets: { ...rules.planets, orbit: { ...rules.planets.orbit, maxTurnsPerSecond: 0.1 } },
    };
    expect(orbitTurnsPerSecond(planet(0.01), frame(), slow)).toBe(0.1);
  });

  it('por debajo del tope sigue Kepler: a 4 UA, 8 veces más despacio que a 1 UA', () => {
    const f = frame();
    const one = orbitTurnsPerSecond(planet(1), f, rules);
    expect(one).toBeLessThan(MAX);
    expect(orbitTurnsPerSecond(planet(4), f, rules)).toBeCloseTo(one / 8, 9);
  });
});

describe('las órbitas no saltan', () => {
  it('al cambiar la velocidad, el giro sigue desde donde estaba', () => {
    const ph = new OrbitPhases();
    expect(ph.turns(1, 0.2, 100)).toBeCloseTo(20, 9);
    const before = ph.turns(1, 0.2, 500);
    const after = ph.turns(1, 0.05, 500);
    expect(gap(before * 2 * Math.PI, after * 2 * Math.PI)).toBeLessThan(1e-6);
    // Y desde ahí avanza a la velocidad nueva.
    expect(ph.turns(1, 0.05, 510) - after).toBeCloseTo(0.5, 9);
  });

  it('cada planeta lleva su propio giro', () => {
    const ph = new OrbitPhases();
    ph.turns(1, 0.2, 10);
    ph.turns(2, 0.1, 10);
    expect(ph.turns(1, 0.2, 20)).toBeCloseTo(4, 9);
    expect(ph.turns(2, 0.1, 20)).toBeCloseTo(2, 9);
  });

  it('un planeta que migra no salta, aunque lleve mucho rato girando', () => {
    const f = frame({ phases: new OrbitPhases() });
    const p = planet(2);
    const clock = 3600;
    const before = planetAngle(p, clock, f, rules);
    p.distance = 2.3;
    expect(gap(planetAngle(p, clock, f, rules), before)).toBeLessThan(1e-6);
    // Sin el giro recordado (el ángulo puro), el mismo cambio lo mandaba a otro sitio.
    const pure = frame();
    p.distance = 2;
    const a = planetAngle(p, clock, pure, rules);
    p.distance = 2.3;
    expect(gap(planetAngle(p, clock, pure, rules), a)).toBeGreaterThan(0.1);
  });

  it('si la estrella pierde masa, sus planetas tampoco saltan', () => {
    const phases = new OrbitPhases();
    const p = planet(1);
    const before = planetAngle(p, 1000, frame({ phases, mass: 1 }), rules);
    expect(gap(planetAngle(p, 1000, frame({ phases, mass: 0.6 }), rules), before)).toBeLessThan(
      1e-6,
    );
  });

  it('olvida los planetas que ya no están', () => {
    const ph = new OrbitPhases();
    ph.turns(1, 0.2, 100);
    ph.turns(2, 0.2, 100);
    ph.keep([2]);
    // El 1 vuelve a empezar como nuevo (sin desfase); el 2 conserva el suyo.
    ph.turns(2, 0.1, 200);
    expect(ph.turns(1, 0.1, 200)).toBeCloseTo(20, 9);
    expect(ph.turns(2, 0.1, 200) % 1).toBeCloseTo((0.2 * 200) % 1, 9);
  });
});
