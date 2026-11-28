// El hito de la fase 9 con la simulación entera y semilla fija (anexo 1 § 3, «la trampa y la
// salida»): una civilización industrial sin los elementos de Electrónica calienta, pierde las
// costas, vuelve a industrializarse y en dos vueltas llega a +4 y muere; otra con ellos llega a
// Electrónica y el planeta vuelve a 0. Y el margen de los umbrales (`hysteresisC`) que lo permite.
import { describe, expect, it } from 'vitest';
import { CLIMATE, climateLevel, heldClimateLevel, type ClimateData } from '../src/rules/climate';
import { rules, type Rules } from '../src/rules/config';
import { COMPOSITION_LENGTH } from '../src/rules/groups';
import type { SimEvent } from '../src/sim/events';
import { updateLife } from '../src/sim/life';
import { formPlanets, reclassify, type Planet } from '../src/sim/planets';
import { addStar, createWorld, drainEvents, type World } from '../src/sim/world';

const MY = 1e6;
const H = CLIMATE.hysteresisC ?? 0;
const ALL = [1, 6, 7, 8, 13, 14, 15, 16, 22, 26, 29, 47, 50, 57, 78, 79, 92];
const SILICON = 14;
const [inner, outer] = rules.planets.habitable as [number, number];
/** En la mitad exterior de la zona templada: a +4 muere la civilización, sin invernadero. */
const OUTER = inner + 0.9 * (outer - inner);

/** Sin azar de colapso ni autodestrucción y con personalidades neutras, como en lifeSim. */
function calm(): Rules {
  const r = structuredClone(rules);
  r.life.collapseChance = 0;
  r.life.atomSelfDestruct = 0;
  r.life.personalities = r.life.personalities.map((k) => ({
    ...k,
    alliance: 0,
    expansionPace: 1,
    labPace: 1,
  }));
  r.life.sharedPlanet = { ...r.life.sharedPlanet, birthChance: 0, settleChance: 0 };
  return r;
}

/** Un planeta con agua y los elementos dados, que ya pasó el bombardeo, en un mundo de semilla 7. */
function world7(elements: number[], distance = OUTER): { world: World; p: Planet } {
  const world = createWorld(rules, 7);
  const c = new Array<number>(COMPOSITION_LENGTH).fill(0);
  c[0] = 70;
  c[3] = 2;
  c[4] = 2;
  const star = addStar(world, { mass: 1, x: 40, y: 30, composition: c }, rules);
  const p = formPlanets(world, rules, star, 1)[0]!;
  p.bornYear = world.year - 500 * MY;
  p.cls = 'rocky';
  p.distance = distance;
  p.bars = { iron: 0.2, rock: 0.4, water: 0.3, gases: 0.05, carbon: 0.05 };
  p.elements = [...elements];
  reclassify(world, rules, p, star);
  drainEvents(world);
  return { world, p };
}

/** Pasa la vida de 10 en 10 M años hasta `my` o hasta que `stop` diga basta. */
function live(world: World, r: Rules, my: number, stop: (e: SimEvent[]) => boolean): SimEvent[] {
  const out: SimEvent[] = [];
  for (let t = 0; t < my; t += 10) {
    world.year += 10 * MY;
    updateLife(world, r, 10 * MY);
    out.push(...drainEvents(world));
    if (stop(out)) break;
  }
  return out;
}

const climateAt = (events: SimEvent[], at: number, up: boolean) =>
  events.find((e) => e.type === 'climate_changed' && e.at === at && e.up === up);

describe('margen de los umbrales', () => {
  it('hacia fuera se alcanza al llegar; hacia 0 se pierde al bajar el margen', () => {
    expect(H).toBeGreaterThan(0);
    expect(heldClimateLevel(3, 4)).toBe(4);
    expect(heldClimateLevel(4, 4 - H + 0.01)).toBe(4);
    expect(heldClimateLevel(4, 4 - H - 0.01)).toBe(3);
    expect(heldClimateLevel(2, 0.2)).toBe(0);
    expect(heldClimateLevel(-3, -3 + H - 0.01)).toBe(-3);
    expect(heldClimateLevel(-3, -3 + H + 0.01)).toBe(-2);
    expect(heldClimateLevel(-1, 0.4)).toBe(0);
    // Desde 0 es el nivel de siempre.
    expect(heldClimateLevel(0, 2.7)).toBe(climateLevel(2.7));
  });

  it('nunca pasa a un umbral que no tenía al volver, ni cruza al otro lado de 0', () => {
    expect(heldClimateLevel(2, 2.2)).toBe(2);
    expect(heldClimateLevel(1, -1.2)).toBe(-1);
    expect(heldClimateLevel(-1, 1.3)).toBe(1);
  });

  it('sin margen en los datos se pierde al bajar del umbral', () => {
    const none = { ...CLIMATE, hysteresisC: 0 } as ClimateData;
    expect(heldClimateLevel(4, 3.99, none)).toBe(3);
  });
});

describe('el hito: la trampa y la salida', () => {
  it('sin silicio: dos vueltas de Industrial, +4 °C y a los 50 M años solo quedan microbios', () => {
    const r = calm();
    const { world, p } = world7(ALL.filter((z) => z !== SILICON));
    const events = live(world, r, 5000, (e) => e.some((x) => x.type === 'climate_extinction'));
    const four = climateAt(events, 4, true)!;
    expect(four).toBeDefined();
    const before = events.slice(0, events.indexOf(four) + 1);
    const industrial = before.filter((e) => e.type === 'civ_stage' && e.stage === 'industrial');
    expect(industrial).toHaveLength(2);
    expect(climateAt(before, 2, true)).toBeDefined();
    // Bajó a Metales dos veces (al perder las costas) y no perdió +4 en ningún momento.
    const fourAt = events.indexOf(four);
    expect(events.slice(fourAt).some((e) => e.type === 'climate_changed' && !e.up)).toBe(false);
    const end = events.find((e) => e.type === 'climate_extinction')!;
    expect(end.year).toBe(four.year + CLIMATE.endings.extinction!.sustainMy * MY);
    expect(events.some((e) => e.type === 'civ_died')).toBe(true);
    expect(world.civs).toHaveLength(0);
    expect(p.life).toMatchObject({ stage: 0, civId: null });
    // Con semilla fija, en el mismo año siempre.
    const again = world7(ALL.filter((z) => z !== SILICON));
    const replay = live(again.world, r, 5000, (e) =>
      e.some((x) => x.type === 'climate_extinction'),
    );
    expect(replay.find((e) => e.type === 'climate_extinction')!.year).toBe(end.year);
  });

  it('con silicio: llega a Electrónica antes de +2 y el clima vuelve a 0', () => {
    const r = calm();
    const { world, p } = world7(ALL);
    const events = live(world, r, 5000, (e) => climateAt(e, 1, false) !== undefined);
    expect(events.some((e) => e.type === 'civ_stage' && e.stage === 'electronic')).toBe(true);
    expect(climateAt(events, 1, false)).toBeDefined();
    expect(climateAt(events, 2, true)).toBeUndefined();
    live(world, r, 200, () => (p.climate ?? 0) === 0);
    expect(p.climate ?? 0).toBe(0);
    expect(world.civs).toHaveLength(1);
  });
});
