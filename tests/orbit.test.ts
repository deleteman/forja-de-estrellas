// Duración de la órbita (tercera ley de Kepler): números de rules.json, el texto de la ficha y la
// animación que va más despacio alrededor de una estrella pequeña.
import { describe, expect, it } from 'vitest';
import { rules } from '../src/rules/config';
import { orbitSpeedFactor, orbitalPeriodDays, orbitalPeriodYears } from '../src/rules/orbit';
import { formatOrbit } from '../src/render/format';
import { distanceText } from '../src/render/ui/planetSheet';
import { rowValueWidth, SHEET } from '../src/render/ui/hud';
import { planetAngle, type SystemFrame } from '../src/render/systemGeometry';
import { measureText } from '../src/render/font';
import { orbitMass, planetYear } from '../src/sim/orbits';
import { createSystem } from '../src/sim/multiples';
import { addStar, createWorld } from '../src/sim/state';
import type { Planet } from '../src/sim/planets';

const DAYS = rules.planets.orbit.daysPerYear;
const planet = (distance: number, extra: Partial<Planet> = {}) =>
  ({ id: 1, hostId: 1, distance, angle: 0, ...extra }) as Planet;

describe('tercera ley de Kepler', () => {
  it('la Tierra tarda un año y Mercurio unos 88 días', () => {
    expect(orbitalPeriodYears(1, 1, rules)).toBeCloseTo(1, 6);
    expect(orbitalPeriodDays(1, 1, rules)).toBeCloseTo(365.25, 3);
    expect(orbitalPeriodDays(0.387, 1, rules)).toBeCloseTo(88, 0);
    // Júpiter, a 5,2 UA: casi 12 años.
    expect(orbitalPeriodYears(5.2, 1, rules)).toBeCloseTo(11.86, 1);
  });

  it('a la misma distancia, alrededor de una estrella pequeña se tarda más', () => {
    expect(orbitalPeriodYears(1, 0.25, rules)).toBeCloseTo(2, 6);
    expect(orbitalPeriodYears(1, 4, rules)).toBeCloseTo(0.5, 6);
  });

  it('una pareja cerrada suma las dos masas para el planeta que las rodea a las dos', () => {
    const world = createWorld(rules, 5);
    const s1 = addStar(world, { mass: 1, x: 40, y: 30 }, rules);
    const s2 = addStar(world, { mass: 0.8, x: 41, y: 30 }, rules);
    createSystem(world, rules, [s1, s2], [0.5], 'player');
    expect(orbitMass(world, planet(3, { circumbinary: true }), s1)).toBeCloseTo(1.8, 6);
    expect(orbitMass(world, planet(3), s1)).toBe(1);
    expect(planetYear(world, rules, planet(1, { circumbinary: true }), s1)).toBeCloseTo(
      1 / Math.sqrt(1.8),
      6,
    );
  });
});

describe('en la ficha del planeta', () => {
  it('días hasta dos años, luego años con un decimal y miles con punto', () => {
    expect(formatOrbit(88 / DAYS, DAYS)).toBe('88 días');
    expect(formatOrbit(1, DAYS)).toBe('365 días');
    expect(formatOrbit(1.88, DAYS)).toBe('687 días');
    expect(formatOrbit(5.5, DAYS)).toBe('5,5 años');
    expect(formatOrbit(11.86, DAYS)).toBe('12 años');
    expect(formatOrbit(2100, DAYS)).toBe('2.100 años');
    expect(formatOrbit(1.5 / DAYS, DAYS)).toBe('1 día');
    expect(formatOrbit(0.2 / DAYS, DAYS)).toBe('menos de un día');
  });

  it('la fila de distancia cabe siempre: si el texto largo no entra, el corto', () => {
    const host = { mass: 1 } as never;
    const x = SHEET.x + 12;
    for (const d of [0.03, 0.39, 1, 5.2, 30, 165]) {
      const options = distanceText(undefined, rules, planet(d), host);
      expect(options[0]).toContain('año:');
      expect(measureText(options.at(-1)!)).toBeLessThanOrEqual(rowValueWidth(x));
      expect(options.some((o) => measureText(o) <= rowValueWidth(x))).toBe(true);
    }
    expect(distanceText(undefined, rules, planet(1), host)[0]).toBe('1 UA · año: 365 días');
  });
});

describe('animación de la vista de sistema', () => {
  const frame = (mass: number): SystemFrame => ({
    cx: 0,
    cy: 0,
    rMin: 10,
    rMax: 80,
    scale: 1,
    mass,
  });

  it('alrededor de una estrella de un cuarto de sol se gira a la mitad de velocidad', () => {
    expect(orbitSpeedFactor(0.25, rules)).toBeCloseTo(0.5, 6);
    const p = planet(1);
    const sun = planetAngle(p, 10, frame(1), rules);
    const dwarf = planetAngle(p, 10, frame(0.25), rules);
    expect(dwarf).toBeCloseTo(sun / 2, 6);
  });

  it('sin masa en el marco se gira como alrededor del Sol', () => {
    const p = planet(2);
    const noMass: SystemFrame = { ...frame(1) };
    delete noMass.mass;
    expect(planetAngle(p, 3, noMass, rules)).toBeCloseTo(planetAngle(p, 3, frame(1), rules), 9);
  });

  it('las órbitas de fuera van más despacio (exponente de rules.json)', () => {
    const f = frame(1);
    expect(planetAngle(planet(4), 1, f, rules)).toBeCloseTo(
      planetAngle(planet(1), 1, f, rules) / Math.pow(4, rules.planets.orbit.auExponent),
      9,
    );
  });
});
