// Escena de prueba de una civilización galáctica (?bench=galactic): una galáctica que ya domina
// GALACTIC_SYSTEMS sistemas, rivales interestelares y vida propia, siempre igual.
import { describe, expect, it } from 'vitest';
import { rules } from '../src/rules/config';
import { stageIndex } from '../src/rules/life';
import { benchFromUrl } from '../src/render/perf/benchScene';
import {
  GALACTIC_SYSTEMS,
  RIVALS,
  RIVAL_SYSTEMS,
  buildGalacticWorld,
  galacticCapital,
} from '../src/render/perf/galacticScene';
import { gravityLimit } from '../src/rules/physics';
import { civPlanets } from '../src/sim/civ';
import { updateLife } from '../src/sim/life';

describe('escena de la galáctica', () => {
  it('se abre con ?bench=galactic', () => {
    expect(benchFromUrl('?bench=galactic')).toBe('galactic');
  });

  it('es siempre la misma', () => {
    const a = buildGalacticWorld(rules);
    const b = buildGalacticWorld(rules);
    expect(a.bodies.map((s) => [s.x, s.y, s.mass])).toEqual(b.bodies.map((s) => [s.x, s.y, s.mass]));
    expect(a.civs.map((c) => [c.name, c.systems])).toEqual(b.civs.map((c) => [c.name, c.systems]));
  });

  it('las estrellas empiezan fuera de la gravedad de las demás: no se juntan y se funden', () => {
    const w = buildGalacticWorld(rules);
    const stars = w.bodies;
    for (let i = 0; i < stars.length; i++) {
      for (let j = i + 1; j < stars.length; j++) {
        const a = stars[i]!;
        const b = stars[j]!;
        const reach = gravityLimit(Math.max(a.mass, b.mass), rules);
        expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(reach);
      }
    }
  });

  it('tiene una galáctica con sus sistemas, por encima del umbral de la secesión', () => {
    const w = buildGalacticWorld(rules);
    const empire = w.civs[0]!;
    expect(empire.stage).toBe(stageIndex('galactic', rules));
    expect(empire.systems.length).toBe(GALACTIC_SYSTEMS);
    expect(GALACTIC_SYSTEMS).toBeGreaterThanOrEqual(rules.life.expansion.secession.minSystems);
    expect(civPlanets(w, empire).length).toBeGreaterThanOrEqual(GALACTIC_SYSTEMS);
    const home = galacticCapital(w)!;
    expect(empire.systems[0]).toBe(home.id);
  });

  it('tiene rivales interestelares y vida propia, y nada en el diario', () => {
    const w = buildGalacticWorld(rules);
    const rivals = w.civs.slice(1);
    expect(rivals).toHaveLength(RIVALS);
    for (const r of rivals) {
      expect(r.stage).toBe(stageIndex('interstellar', rules));
      expect(r.systems.length).toBe(RIVAL_SYSTEMS);
    }
    expect(w.planets.some((p) => p.life && p.life.civId === null)).toBe(true);
    expect(w.pending).toHaveLength(0);
    expect(w.journal).toHaveLength(0);
  });

  it('la vida sigue: la galáctica no se extingue al arrancar', () => {
    const w = buildGalacticWorld(rules);
    for (let i = 0; i < 20; i++) updateLife(w, rules, 5e6);
    const empire = w.civs.find((c) => c.id === 1);
    expect(empire).toBeDefined();
    expect(empire!.systems.length).toBeGreaterThan(0);
  });
});
