// Reglas puras de las estrellas múltiples (rules/multiples.ts) y la vida con dos soles.
import { describe, expect, it } from 'vitest';
import { rules } from '../src/rules/config';
import { lifeIsDue, lifeYears } from '../src/rules/life';
import {
  circumbinaryLimits,
  closeSeparation,
  coreSeparation,
  inspiralSeparation,
  inspiralYearsLeft,
  isClosePair,
  mapRadiusCells,
  orbitAllowed,
  outerSeparation,
  pairRadii,
  singleStarLimits,
  splitMasses,
  starCount,
  systemLabel,
  transferAmount,
  turnRate,
} from '../src/rules/multiples';

const m = rules.multiples;

describe('cuántas estrellas salen de una nube', () => {
  it('por debajo de minSplitMass o sin suerte, una sola', () => {
    expect(starCount(m.minSplitMass * 0.9, 0, [0, 0], rules)).toBe(1);
    expect(starCount(10, m.splitChance, [0, 0], rules)).toBe(1);
  });

  it('con suerte, dos; y una más por cada tirada buena seguida, hasta maxStars', () => {
    expect(starCount(10, 0, [m.extraChance], rules)).toBe(2);
    expect(starCount(10, 0, [0, m.extraChance, 0], rules)).toBe(3);
    expect(starCount(10, 0, Array(20).fill(0), rules)).toBe(m.maxStars);
  });

  it('la masa se reparte entera, de mayor a menor, sin bajar de massShareMin', () => {
    const masses = splitMasses(3, [0, 1], rules);
    expect(masses.reduce((s, x) => s + x, 0)).toBeCloseTo(3);
    expect([...masses].sort((a, b) => b - a)).toEqual(masses);
    expect(masses[2]! / masses[0]!).toBeCloseTo(m.massShareMin);
  });
});

describe('separaciones y forma', () => {
  it('la pareja central nace entre sepAU[0] y sepAU[1]; la cerrada no pasa de closeAU', () => {
    expect(coreSeparation(0, rules)).toBeCloseTo(m.sepAU[0]!);
    expect(coreSeparation(1, rules)).toBeCloseTo(m.sepAU[1]!);
    expect(closeSeparation(1, rules)).toBeCloseTo(m.closeAU);
    expect(isClosePair(closeSeparation(0.5, rules), rules)).toBe(true);
    expect(isClosePair(m.closeAU * 2, rules)).toBe(false);
  });

  it('una estrella de fuera gira al menos hierarchyFactor veces más lejos', () => {
    expect(outerSeparation(10, 1, rules)).toBe(10 * m.hierarchyFactor);
    expect(outerSeparation(10, 1000, rules)).toBe(1000);
  });

  it('en el mapa, al menos mapMinCells + nivel × mapLevelCells', () => {
    expect(mapRadiusCells(1, 0, rules)).toBe(m.mapMinCells);
    expect(mapRadiusCells(1, 2, rules)).toBe(m.mapMinCells + 2 * m.mapLevelCells);
    expect(mapRadiusCells(rules.map.cellAU * 5, 0, rules)).toBe(5);
  });

  it('las de fuera giran más despacio; la ligera de la pareja, más lejos del centro', () => {
    expect(turnRate(0, rules)).toBeCloseTo(2 * Math.PI * m.turnsPerSecond);
    expect(turnRate(1, rules)).toBeLessThan(turnRate(0, rules));
    const [ra, rb] = pairRadii(3, 2, 1);
    expect(ra + rb).toBeCloseTo(3);
    expect(rb).toBeCloseTo(2 * ra);
  });

  it('el nombre del sistema sigue a sus estrellas', () => {
    expect(systemLabel(2)).toBe('Estrella doble');
    expect(systemLabel(3)).toBe('Sistema triple');
    expect(systemLabel(6)).toBe('Sistema de 6 estrellas');
  });
});

describe('dónde caben planetas', () => {
  it('alrededor de las dos: más allá de pTypeFactor × separación', () => {
    const lim = circumbinaryLimits(1, 100, rules);
    expect(lim.minAU).toBe(m.pTypeFactor);
    expect(lim.maxAU).toBe(m.sTypeFactor * 100);
    expect(orbitAllowed(m.pTypeFactor * 0.9, lim)).toBe(false);
    expect(orbitAllowed(m.pTypeFactor * 1.1, lim)).toBe(true);
  });

  it('alrededor de una: por dentro de sTypeFactor × la compañera más cercana', () => {
    const lim = singleStarLimits(10, rules);
    expect(orbitAllowed(m.sTypeFactor * 10 * 0.9, lim)).toBe(true);
    expect(orbitAllowed(m.sTypeFactor * 10 * 1.1, lim)).toBe(false);
  });
});

describe('paso de gas y espiral', () => {
  it('pasa transferPerMy por millón de años, sin dejar a la donante bajo minDonorMass', () => {
    expect(transferAmount(1e6, 5, rules)).toBeCloseTo(m.transferPerMy);
    expect(transferAmount(1e12, 1, rules)).toBeCloseTo(1 - m.minDonorMass);
    expect(transferAmount(1e6, m.minDonorMass, rules)).toBe(0);
  });

  it('la espiral acerca la pareja y la cuenta atrás cuadra con ella', () => {
    const left = inspiralYearsLeft(1, rules);
    expect(left).toBeGreaterThan(0);
    expect(inspiralSeparation(1, left, rules)).toBeCloseTo(m.mergeAU, 6);
    expect(inspiralSeparation(1, 1e6, rules)).toBeCloseTo(Math.exp(-m.inspiralPerMy));
    expect(inspiralYearsLeft(m.mergeAU / 2, rules)).toBe(0);
  });
});

describe('vida con dos soles', () => {
  it('necesita circumbinaryLifePace veces más estabilidad', () => {
    const base = lifeYears(rules.life.stableMy, rules);
    expect(lifeIsDue(base, rules)).toBe(true);
    expect(lifeIsDue(base, rules, true)).toBe(false);
    expect(lifeIsDue(base * m.circumbinaryLifePace, rules, true)).toBe(true);
  });
});
