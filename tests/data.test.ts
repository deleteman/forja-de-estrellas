// Comprueba que los archivos que edita el diseñador siguen teniendo la forma que espera el código.
import { describe, expect, it } from 'vitest';
import elements from '../data/elements.json';
import { rules } from '../src/rules/config';

const FAMILIES = new Set([
  'alkali',
  'alkaline_earth',
  'transition',
  'post_transition',
  'metalloid',
  'nonmetal',
  'halogen',
  'noble_gas',
  'lanthanide',
  'actinide',
]);

const SOURCES = new Set([
  '',
  'bigbang',
  'cosmic_rays',
  'red_giant',
  's_process',
  'massive_core',
  'supernova',
  'supernova_ia',
  'kilonova',
  'decay',
  'lab_atom',
  'lab_space',
  'lab_interstellar',
  'ephemeral',
]);

describe('data/rules.json', () => {
  it('las bandas de masa van de menor a mayor y empiezan en la masa de ignición', () => {
    const maxes = rules.stars.bands.map((b) => b.max);
    expect([...maxes].sort((a, b) => a - b)).toEqual(maxes);
    expect(maxes[0]).toBe(rules.stars.ignitionMass);
  });

  it('las fases de una estrella suman 1', () => {
    const p = rules.stars.phases;
    expect(p.mainSequence + p.redGiant + p.nebula).toBeCloseTo(1, 6);
  });

  it('la simulación tiene valores válidos', () => {
    expect(rules.sim.stepsPerSecond).toBeGreaterThan(0);
    expect(rules.sim.maxStepsPerFrame).toBeGreaterThanOrEqual(1);
    expect(rules.sim.speeds.length).toBeGreaterThan(0);
  });

  it('la zona templada tiene borde interior y exterior', () => {
    const [inner, outer] = rules.planets.habitable;
    expect(inner).toBeLessThan(outer!);
  });
});

describe('data/elements.json', () => {
  it('tiene los 118 elementos en orden', () => {
    expect(elements).toHaveLength(118);
    elements.forEach((e, i) => expect(e.z).toBe(i + 1));
  });

  it('cada elemento tiene símbolo, nombre y una familia conocida', () => {
    for (const e of elements) {
      expect(e.symbol, `z=${e.z}`).toMatch(/^[A-Z][a-z]?$/);
      expect(e.name.length, `z=${e.z}`).toBeGreaterThan(0);
      expect(FAMILIES.has(e.family), `${e.symbol}: familia ${e.family}`).toBe(true);
    }
  });

  it('los símbolos no se repiten', () => {
    expect(new Set(elements.map((e) => e.symbol)).size).toBe(118);
  });

  it('el campo source es vacío o una fábrica conocida', () => {
    for (const e of elements) {
      expect(SOURCES.has(e.source), `${e.symbol}: source ${e.source}`).toBe(true);
    }
  });

  it('hay 15 lantánidos', () => {
    expect(elements.filter((e) => e.family === 'lanthanide')).toHaveLength(15);
  });
});
