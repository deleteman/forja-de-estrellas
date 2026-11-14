// Personalidad de civilización (extra de la fase 4): sesga alianzas, expansión y laboratorio.
import { describe, expect, it } from 'vitest';
import { journalText } from '../src/journal/text';
import { allianceChance, personalityOf } from '../src/rules/civs';
import { rules } from '../src/rules/config';
import { COMPOSITION_LENGTH } from '../src/rules/groups';
import { stageIndex } from '../src/rules/life';
import { deserialize, serialize } from '../src/save/serialize';
import type { Body } from '../src/sim/bodies';
import { createCiv, type Civ } from '../src/sim/civ';
import type { SimEvent } from '../src/sim/events';
import { startLife, updateLife } from '../src/sim/life';
import { formPlanets, reclassify, type Planet } from '../src/sim/planets';
import { addStar, createWorld, drainEvents, type World } from '../src/sim/world';

function star(world: World, x: number): Body {
  const composition = new Array<number>(COMPOSITION_LENGTH).fill(0);
  composition[0] = 70;
  return addStar(world, { mass: 1, x, y: 30, composition }, rules);
}

function earth(world: World, s: Body): Planet {
  const p = formPlanets(world, rules, s, 1)[0]!;
  p.cls = 'rocky';
  p.distance = 1;
  p.bars = { iron: 0.2, rock: 0.4, water: 0.3, gases: 0.05, carbon: 0.05 };
  p.elements = [1, 6, 7, 8, 15, 16];
  reclassify(world, rules, p, s);
  return p;
}

function civIn(world: World, s: Body, stage: string, personality: string): Civ {
  const p = earth(world, s);
  startLife(world, p, s);
  const civ = createCiv(world, rules, p, s)!;
  civ.stage = stageIndex(stage, rules);
  civ.stageYears = -1e12;
  civ.personality = personality;
  // Raza neutra (humanoides): aquí solo se mide la personalidad.
  civ.race = 'human';
  p.life!.stage = civ.stage;
  drainEvents(world);
  return civ;
}

/** Millones de años hasta que reclama el sistema de al lado. */
function claimTime(personality: string): number {
  const r = structuredClone(rules);
  r.life.collapseChance = 0;
  const world = createWorld(rules, 1);
  const civ = civIn(world, star(world, 40), 'interstellar', personality);
  earth(world, star(world, 46));
  for (let t = 1; t <= 200; t++) {
    world.year += 1e6;
    updateLife(world, r, 1e6);
    // Lo que marca su ritmo es cuándo sale la nave (llegar tarda lo mismo para todas).
    if (world.ships.length > 0 || civ.systems.length > 1) return t;
  }
  return Infinity;
}

describe('personalidades', () => {
  it('rules.json trae pacífica, expansiva y científica', () => {
    expect(rules.life.personalities.map((p) => p.id)).toEqual([
      'peaceful',
      'expansive',
      'scientific',
    ]);
    expect(personalityOf('nada', rules).id).toBe('peaceful');
  });

  it('la alianza suma lo de las dos personalidades, entre 0 y 1', () => {
    const peaceful = personalityOf('peaceful', rules);
    const expansive = personalityOf('expansive', rules);
    expect(allianceChance(peaceful, peaceful, rules)).toBe(1);
    expect(allianceChance(expansive, expansive, rules)).toBeCloseTo(0.1, 10);
    expect(allianceChance(peaceful, expansive, rules)).toBeCloseTo(0.6, 10);
  });

  it('cada civilización nace con una personalidad válida, igual con la misma semilla', () => {
    const make = () => {
      const world = createWorld(rules, 9);
      const s = star(world, 40);
      const p = earth(world, s);
      startLife(world, p, s);
      return createCiv(world, rules, p, s)!.personality;
    };
    expect(rules.life.personalities.map((p) => p.id)).toContain(make());
    expect(make()).toBe(make());
  });

  it('la expansiva reclama antes que la pacífica (claimEveryMy × su ritmo)', () => {
    expect(claimTime('expansive')).toBe(25);
    expect(claimTime('peaceful')).toBe(75);
    expect(claimTime('scientific')).toBe(60);
  });

  it('la científica fabrica elementos de laboratorio el doble de deprisa', () => {
    const world = createWorld(rules, 1);
    const civ = civIn(world, star(world, 40), 'atom', 'scientific');
    world.year += 1e4;
    updateLife(world, rules, 1e4);
    expect(civ.labDue).toBeGreaterThanOrEqual(5e6);
    expect(civ.labDue).toBeLessThanOrEqual(25e6);
  });

  it('el diario cuenta su personalidad al nacer', () => {
    const e: SimEvent = {
      type: 'civ_born',
      year: 0,
      name: 'Kanos',
      planet: 'Tera',
      personality: 'scientific',
    };
    expect(journalText(e, rules)).toBe('Nace la civilización Kanos en Tera, científica');
  });

  it('una partida de la versión 6 carga con personalidad', () => {
    const world = createWorld(rules, 1);
    civIn(world, star(world, 40), 'tribes', 'expansive');
    const raw = JSON.parse(serialize(world, { unlocked: [], seen: [], years: {} }, 0));
    raw.version = 6;
    delete raw.world.civs[0].personality;
    expect(deserialize(JSON.stringify(raw), rules)!.world.civs[0]!.personality).toBe('peaceful');
  });
});
