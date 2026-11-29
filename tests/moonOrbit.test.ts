// Órbita de una luna alrededor de su planeta (fase 10; moonOrbitDays de src/rules/moons.ts,
// moonOrbitOf de src/sim/moons.ts y la fila «Dist.» de la ficha): Kepler con la masa del planeta,
// y la ficha de una luna dice su vuelta a su planeta, no el año de él.
import { describe, expect, it } from 'vitest';
import { rules } from '../src/rules/config';
import { moonDistanceKm, moonOrbitDays } from '../src/rules/moons';
import { formatKm, formatMoonOrbit } from '../src/render/format';
import { distanceText } from '../src/render/ui/planetSheet';
import { moonOrbitOf, moonsOf } from '../src/sim/moons';
import { formPlanets } from '../src/sim/planets';
import { addStar, createWorld } from '../src/sim/world';
import { CARBON, COMPOSITION_LENGTH, IRON } from '../src/rules/groups';

describe('lo que tarda en dar la vuelta (Kepler)', () => {
  it('la Luna (60 radios de la Tierra) tarda unos 27 días e Ío (5,9 radios de Júpiter) casi 2', () => {
    expect(moonOrbitDays(60, 1, 1)).toBeCloseTo(27.2, 0);
    expect(moonOrbitDays(5.9, 11.2, 318)).toBeCloseTo(1.77, 1);
  });

  it('más lejos tarda más; alrededor de un planeta más pesado, menos', () => {
    expect(moonOrbitDays(6, 1, 1)).toBeGreaterThan(moonOrbitDays(3, 1, 1));
    expect(moonOrbitDays(3, 1, 10)).toBeLessThan(moonOrbitDays(3, 1, 1));
  });

  it('la distancia de la Luna sale a unos 384.000 km', () => {
    expect(moonDistanceKm(60.3, 1)).toBeCloseTo(384000, -3);
  });

  it('textos: horas por debajo de un día, días con un decimal hasta diez', () => {
    expect(formatMoonOrbit(0.5)).toBe('12 horas');
    expect(formatMoonOrbit(1.77)).toBe('1,8 días');
    expect(formatMoonOrbit(27.3)).toBe('27 días');
    expect(formatKm(384400)).toBe('384.000 km');
  });
});

describe('la ficha de una luna', () => {
  it('dice su distancia a su planeta y su vuelta, no el año del planeta', () => {
    const c = new Array<number>(COMPOSITION_LENGTH).fill(0);
    c[0] = 70.5;
    c[1] = 23.5;
    c[3] = 1.5;
    c[CARBON] = 0.3;
    c[4] = 4.2;
    c[IRON] = 1.2;
    c[5] = 0.3;
    for (let seed = 1; seed < 50; seed++) {
      const world = createWorld(rules, seed);
      const star = addStar(world, { mass: 1, x: 40, y: 30, composition: c }, rules);
      const host = formPlanets(world, rules, star, 8).find((p) => moonsOf(world, p.id).length > 0);
      if (!host) continue;
      const moon = moonsOf(world, host.id)[0]!;
      const orbit = moonOrbitOf(world, rules, moon)!;
      expect(orbit.host).toBe(host);
      const texts = distanceText(world, rules, moon, star);
      expect(texts[0]).toBe(`${formatKm(orbit.km)} · vuelta: ${formatMoonOrbit(orbit.days)}`);
      expect(texts.some((t) => t.includes('año') || t.includes('UA'))).toBe(false);
      // Un planeta sigue diciendo su año.
      expect(distanceText(world, rules, host, star)[0]).toContain('año');
      return;
    }
    throw new Error('sin lunas');
  });
});
