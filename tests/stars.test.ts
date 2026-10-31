import { describe, expect, it } from 'vitest';
import { rules } from '../src/rules/config';
import { starRadius, starTypeForMass } from '../src/rules/stars';
import { protostarOutcome } from '../src/sim/protostar';

const bands = rules.stars.bands;

describe('masa → tipo de estrella (bandas de rules.json)', () => {
  it.each([
    [0.03, 'brown_dwarf'],
    [0.2, 'red_dwarf'],
    [1, 'sunlike'],
    [4, 'white'],
    [15, 'blue_giant'],
    [60, 'hypergiant'],
  ])('%f soles → %s', (mass, type) => {
    expect(starTypeForMass(mass, bands)).toBe(type);
  });

  it.each([
    [0.0799, 'brown_dwarf'],
    [0.08, 'red_dwarf'],
    [0.4999, 'red_dwarf'],
    [0.5, 'sunlike'],
    [1.999, 'sunlike'],
    [2, 'white'],
    [7.999, 'white'],
    [8, 'blue_giant'],
    [24.99, 'blue_giant'],
    [25, 'hypergiant'],
  ])('borde: %f soles → %s', (mass, type) => {
    expect(starTypeForMass(mass, bands)).toBe(type);
  });

  it('una masa enorme sigue siendo hipergigante', () => {
    expect(starTypeForMass(5000, bands)).toBe('hypergiant');
  });
});

describe('ignición', () => {
  it('se enciende exactamente en ignitionMass', () => {
    expect(protostarOutcome(rules.stars.ignitionMass, rules)).toBe('star');
  });

  it('justo por debajo se queda en enana marrón', () => {
    expect(protostarOutcome(rules.stars.ignitionMass - 1e-6, rules)).toBe('brown_dwarf');
  });

  it('por debajo del mínimo de enana marrón el gas se dispersa', () => {
    expect(protostarOutcome(rules.stars.brownDwarfMinMass - 1e-6, rules)).toBe('dispersed');
    expect(protostarOutcome(rules.stars.brownDwarfMinMass, rules)).toBe('brown_dwarf');
  });
});

describe('radio de la estrella', () => {
  it('crece con la masa (masa^0,8) hasta el tope', () => {
    const r1 = starRadius(1, rules);
    const r2 = starRadius(2, rules);
    expect(r2 / r1).toBeCloseTo(Math.pow(2, rules.stars.radiusExponent), 5);
    expect(starRadius(10_000, rules)).toBeCloseTo(rules.stars.radiusMax / 4, 5);
  });
});
