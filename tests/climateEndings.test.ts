// Finales del clima (fase 9, anexo 1 § 3): a +4 °C sostenido muere la civilización y solo quedan
// microbios; en la mitad interior de la zona templada el invernadero se dispara y el planeta es un
// mundo de lava; a −3 °C sostenido llega la bola de nieve temporal.
import { describe, expect, it } from 'vitest';
import {
  CLIMATE,
  greenhouseClimate,
  innerTemperate,
  sustained,
  type ClimateData,
} from '../src/rules/climate';
import { rules } from '../src/rules/config';
import { COMPOSITION_LENGTH } from '../src/rules/groups';
import { stageIndex } from '../src/rules/life';
import { historyText, isCatastrophe } from '../src/render/ui/planetHistory';
import type { Body } from '../src/sim/bodies';
import { createCiv, type Civ } from '../src/sim/civ';
import { evaluateClimate } from '../src/sim/climate';
import { CLIMATE_ENDINGS } from '../src/sim/climateEndings/registry';
import { startLife } from '../src/sim/lifeState';
import { formPlanets, planetClimate, reclassify, type Planet } from '../src/sim/planets';
import { addStar, createWorld, drainEvents, type World } from '../src/sim/world';

const MY = 1e6;
const E = CLIMATE.endings;
const LAVA_MY = Number(E.runaway!.lavaInMy);
const ALL = [1, 6, 7, 8, 13, 14, 15, 16, 22, 26, 29, 47, 50, 57, 78, 79, 92];

function planetWorld(distance: number): { world: World; star: Body; p: Planet } {
  const world = createWorld(rules, 4);
  const c = new Array<number>(COMPOSITION_LENGTH).fill(0);
  c[0] = 70;
  const star = addStar(world, { mass: 1, x: 40, y: 30, composition: c }, rules);
  const p = formPlanets(world, rules, star, 1)[0]!;
  p.cls = 'rocky';
  p.distance = distance;
  p.heat = 0;
  p.mass = 1;
  p.bars = { iron: 0.2, rock: 0.5, water: 0.12, gases: 0.16, carbon: 0.02 };
  p.elements = [...ALL];
  reclassify(world, rules, p, star);
  startLife(world, p, star);
  drainEvents(world);
  return { world, star, p };
}

function civWorld(
  distance: number,
  stage: string,
): { world: World; star: Body; p: Planet; civ: Civ } {
  const { world, star, p } = planetWorld(distance);
  const civ = createCiv(world, rules, p, star)!;
  civ.stage = stageIndex(stage, rules);
  p.life!.stage = civ.stage;
  civ.stageYears = 0;
  drainEvents(world);
  return { world, star, p, civ };
}

/** Avanza `my` millones de años evaluando el clima cada evaluateMy, como la simulación. */
function run(world: World, p: Planet, my: number, data: ClimateData = CLIMATE): string[] {
  const types: string[] = [];
  for (let t = 0; t < my; t += CLIMATE.evaluateMy) {
    world.year += CLIMATE.evaluateMy * MY;
    evaluateClimate(world, rules, p, CLIMATE.evaluateMy * MY, data);
    types.push(...drainEvents(world).map((e) => e.type));
  }
  return types;
}

const [inner, outer] = rules.planets.habitable as [number, number];
const INNER = inner + 0.1 * (outer - inner);
const OUTER = inner + 0.9 * (outer - inner);

describe('reglas puras de los finales', () => {
  it('sostenido: en el umbral del final y durante sustainMy', () => {
    const e = E.extinction!;
    expect(sustained(4, 0, (e.sustainMy - 1) * MY, e)).toBe(false);
    expect(sustained(4, 0, e.sustainMy * MY, e)).toBe(true);
    expect(sustained(3, 0, 1e12, e)).toBe(false);
    expect(sustained(4, undefined, 1e12, e)).toBe(false);
  });

  it('la mitad interior de la zona templada, que se estira con √L', () => {
    const share = E.runaway!.zoneShare!;
    expect(innerTemperate(INNER, 1, share, rules)).toBe(true);
    expect(innerTemperate(OUTER, 1, share, rules)).toBe(false);
    expect(innerTemperate(inner * 0.5, 1, share, rules)).toBe(false);
    expect(innerTemperate(INNER * 2, 4, share, rules)).toBe(true);
  });

  it('el invernadero sube en línea recta hasta su objetivo', () => {
    const g = { start: 0, until: 100, fromC: 4 };
    expect(greenhouseClimate(g, 104, 0)).toBe(4);
    expect(greenhouseClimate(g, 104, 50)).toBe(54);
    expect(greenhouseClimate(g, 104, 200)).toBe(104);
  });

  it('cada final de climate.json tiene su módulo registrado, y al revés', () => {
    expect(CLIMATE_ENDINGS.map((e) => e.id).sort()).toEqual(Object.keys(E).sort());
  });
});

describe('extinción a +4 °C sostenido', () => {
  it('la civilización muere a los sustainMy millones de años; quedan microbios', () => {
    const { world, p, civ } = civWorld(OUTER, 'industrial');
    p.climate = 4.5;
    run(world, p, CLIMATE.evaluateMy);
    expect(p.climateLevel).toBe(4);
    const first = run(world, p, E.extinction!.sustainMy - CLIMATE.evaluateMy * 2);
    expect(first).not.toContain('climate_extinction');
    expect(world.civs).toContain(civ);
    const types = run(world, p, CLIMATE.evaluateMy * 2);
    expect(types).toContain('climate_extinction');
    expect(types).toContain('civ_died');
    expect(world.civs).not.toContain(civ);
    expect(p.life).toMatchObject({ stage: 0, civId: null });
    // Fuera de la mitad interior, el invernadero no se dispara.
    expect(p.greenhouse).toBeUndefined();
    const h = p.history.find((x) => x.kind === 'climate_extinction')!;
    expect(historyText(h)).toBe(`el calor acaba con ${civ.name}: solo quedan microbios`);
    expect(isCatastrophe(h)).toBe(true);
  });

  it('bajar de +4 antes de tiempo reinicia la cuenta', () => {
    const { world, p, civ } = civWorld(OUTER, 'metals');
    p.climate = 4.1;
    run(world, p, E.extinction!.sustainMy - CLIMATE.evaluateMy);
    p.climate = 3.5;
    run(world, p, CLIMATE.evaluateMy);
    p.climate = 4.1;
    run(world, p, E.extinction!.sustainMy - CLIMATE.evaluateMy);
    expect(world.civs).toContain(civ);
  });

  it('una civilización con cúpulas (surviveClimate) aguanta', () => {
    const { world, p, civ } = civWorld(OUTER, rules.life.abilities.surviveClimate);
    // Ya en +4 (sin cruzar umbrales, para que la costa no la hunda una etapa).
    p.climate = 8;
    p.climateLevel = 4;
    p.climateSince = world.year;
    expect(run(world, p, E.extinction!.sustainMy * 2)).not.toContain('climate_extinction');
    expect(world.civs).toContain(civ);
    expect(p.life!.stage).toBe(civ.stage);
  });
});

describe('invernadero descontrolado', () => {
  it('en la mitad interior: se dispara y en lavaInMy es un mundo de lava sin vida', () => {
    const { world, star, p } = civWorld(INNER, 'industrial');
    p.climate = 4.5;
    run(world, p, CLIMATE.evaluateMy);
    const start = run(world, p, E.runaway!.sustainMy);
    expect(start).toContain('runaway_greenhouse');
    expect(p.greenhouse).toBeDefined();
    expect(historyText(p.history.find((h) => h.kind === 'greenhouse')!)).toBe(
      `el invernadero se dispara: mundo de lava en ${E.runaway!.lavaInMy} M años`,
    );
    // A medio camino el planeta ya está más caliente, y no se enfría aunque no haya civilización.
    run(world, p, LAVA_MY / 2);
    const mid = planetClimate(p, star, rules).tempK;
    expect(p.climate!).toBeGreaterThan(4.5);
    const events: string[] = [];
    const typeChanges: unknown[] = [];
    for (let t = 0; t < LAVA_MY / 2 + CLIMATE.evaluateMy; t += CLIMATE.evaluateMy) {
      world.year += CLIMATE.evaluateMy * MY;
      evaluateClimate(world, rules, p, CLIMATE.evaluateMy * MY);
      for (const e of drainEvents(world)) {
        events.push(e.type);
        if (e.type === 'planet_type_changed') typeChanges.push(e);
      }
    }
    expect(planetClimate(p, star, rules).tempK).toBeGreaterThan(mid);
    expect(p.type).toBe('lava');
    expect(typeChanges).toContainEqual(
      expect.objectContaining({ planetType: 'lava', cause: 'climate' }),
    );
    expect(events).toContain('life_ended');
    expect(p.life).toBeNull();
    expect(p.greenhouse!.done).toBe(true);
    // Sin vuelta atrás: sigue siendo lava.
    run(world, p, 500);
    expect(p.type).toBe('lava');
  });
});

describe('bola de nieve temporal', () => {
  it('a −3 °C sostenido se hiela; la civilización pierde la mitad de sus ciudades', () => {
    const { world, p, civ } = civWorld(OUTER, 'metals');
    const before = civ.stage;
    p.climate = -6;
    run(world, p, CLIMATE.evaluateMy);
    expect(p.climateLevel).toBe(-3);
    const types = run(world, p, E.snowball!.sustainMy);
    expect(types).toContain('snowball_started');
    expect(p.frozenSince).toBeDefined();
    const h = p.history.find((x) => x.kind === 'snowball')!;
    expect(isCatastrophe(h)).toBe(true);
    expect(Number(h.value)).toBeGreaterThan(0);
    expect(civ.stage).toBe(before - 1);
    expect(historyText(h)).toMatch(/^el planeta se hiela entero: se pierden \d+ ciudad/);
    // No se repite mientras dure.
    expect(run(world, p, E.snowball!.sustainMy)).not.toContain('snowball_started');
    // Al salir de −3 se deshiela.
    p.climate = -1;
    expect(run(world, p, CLIMATE.evaluateMy)).toContain('snowball_ended');
    expect(p.frozenSince).toBeUndefined();
    expect(historyText(p.history.filter((x) => x.kind === 'snowball').pop()!)).toBe(
      'se deshiela la bola de nieve',
    );
  });

  it('sin civilización, la vida compleja vuelve a microbios según microbeChance', () => {
    const withChance = (chance: number): ClimateData => {
      const d = structuredClone(CLIMATE);
      d.endings.snowball!.microbeChance = chance;
      return d;
    };
    for (const [chance, stage] of [
      [1, 0],
      [0, 1],
    ] as const) {
      const { world, p } = planetWorld(OUTER);
      p.life!.stage = 1;
      p.climate = -6;
      run(world, p, E.snowball!.sustainMy + CLIMATE.evaluateMy, withChance(chance));
      expect(p.frozenSince).toBeDefined();
      expect(p.life!.stage).toBe(stage);
    }
  });

  it('en 10.000 bolas de nieve, la vida vuelve a microbios cerca de la mitad de las veces', async () => {
    const { snowballRoll } = await import('../src/sim/climateEndings/snowball');
    const { world, p } = planetWorld(OUTER);
    let n = 0;
    for (let i = 0; i < 10000; i++) {
      world.year = i * 37 * MY;
      if (snowballRoll(world, p) < E.snowball!.microbeChance!) n++;
    }
    expect(n / 10000).toBeGreaterThan(E.snowball!.microbeChance! - 0.03);
    expect(n / 10000).toBeLessThan(E.snowball!.microbeChance! + 0.03);
  });
});
