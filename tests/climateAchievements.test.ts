// Logros de la categoría I (fase 9, anexo 1 § 7): Invernadero, A tiempo, Atlántida, Venus,
// Deshielo industrial, Bombero cósmico, Invierno largo, Toba, Defensa planetaria y Reciclaje.
// Las condiciones son declarativas (data/achievements.json); aquí se comprueba que los eventos
// que publica la simulación las cumplen, y que los casos de al lado no.
import { describe, expect, it } from 'vitest';
import achievementsJson from '../data/achievements.json';
import { eventLeaves, matchesEvent, type Condition } from '../src/achievements/conditions';
import { cool, heat } from '../src/input/powers/heat';
import type { PowerEnv } from '../src/input/powers/types';
import { CLIMATE } from '../src/rules/climate';
import { rules } from '../src/rules/config';
import { COMPOSITION_LENGTH } from '../src/rules/groups';
import { stageIndex } from '../src/rules/life';
import type { Body } from '../src/sim/bodies';
import { createCiv, type Civ } from '../src/sim/civ';
import { evaluateClimate } from '../src/sim/climate';
import type { SimEvent } from '../src/sim/events';
import { startLife } from '../src/sim/lifeState';
import { formPlanets, reclassify, type Planet } from '../src/sim/planets';
import { addStar, createWorld, drainEvents, type World } from '../src/sim/world';

const MY = 1e6;
const E = CLIMATE.endings;
const ALL = [1, 6, 7, 8, 13, 14, 15, 16, 22, 26, 29, 47, 50, 57, 78, 79, 92];
const TEN = [
  'invernadero',
  'a_tiempo',
  'atlantida',
  'venus',
  'deshielo_industrial',
  'bombero_cosmico',
  'invierno_largo',
  'toba',
  'defensa_planetaria',
  'reciclaje',
];

const defs = achievementsJson as Array<{
  id: string;
  category: string;
  points: number;
  when: Condition;
}>;
const when = (id: string) => defs.find((d) => d.id === id)!.when;
/** ¿Algún evento de la lista cumple alguna hoja de la condición del logro? */
const earns = (id: string, events: Array<Partial<SimEvent> & { type: string }>) =>
  eventLeaves(when(id)).some((leaf) =>
    events.some((e) => matchesEvent(leaf, { year: 0, ...e } as SimEvent)),
  );

const [inner, outer] = rules.planets.habitable as [number, number];
const INNER = inner + 0.1 * (outer - inner);
const MIDDLE = inner + 0.5 * (outer - inner);
const OUTER = inner + 0.9 * (outer - inner);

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

function civWorld(distance: number, stage: string): { world: World; p: Planet; civ: Civ } {
  const { world, star, p } = planetWorld(distance);
  const civ = createCiv(world, rules, p, star)!;
  setStage(civ, p, stage);
  drainEvents(world);
  return { world, p, civ };
}

function setStage(civ: Civ, p: Planet, stage: string): void {
  civ.stage = stageIndex(stage, rules);
  p.life!.stage = civ.stage;
  civ.stageYears = 0;
}

/** Avanza `my` millones de años evaluando el clima cada evaluateMy, como la simulación. */
function run(world: World, p: Planet, my: number): SimEvent[] {
  const out: SimEvent[] = [];
  for (let t = 0; t < my; t += CLIMATE.evaluateMy) {
    world.year += CLIMATE.evaluateMy * MY;
    evaluateClimate(world, rules, p, CLIMATE.evaluateMy * MY);
    out.push(...drainEvents(world));
  }
  return out;
}

const envOf = (world: World) => ({ world, rules }) as unknown as PowerEnv;

describe('categoría I: Mundos vivos', () => {
  it('están los diez, en la categoría I, con los puntos del anexo', () => {
    const points = Object.fromEntries(
      defs.filter((d) => TEN.includes(d.id)).map((d) => [d.id, d.points]),
    );
    expect(Object.keys(points).sort()).toEqual([...TEN].sort());
    expect(defs.filter((d) => TEN.includes(d.id)).every((d) => d.category === 'I')).toBe(true);
    expect(points).toMatchObject({ a_tiempo: 3, venus: 2, invernadero: 1, reciclaje: 1 });
  });
});

describe('logros del clima', () => {
  it('Invernadero: una Industrial lleva su planeta a +3 °C; con Calentar, no', () => {
    const { world, p, civ } = civWorld(MIDDLE, 'industrial');
    // La trampa: a +2 pierde las costas y baja a Edad de los metales; se recupera y sigue.
    const first = run(world, p, 2 / 0.04 + CLIMATE.evaluateMy);
    expect(first.find((e) => e.type === 'civ_stage')).toMatchObject({ stage: 'metals' });
    expect(earns('invernadero', first)).toBe(false);
    setStage(civ, p, 'industrial');
    p.climate = (p.climate ?? 0) + 1; // el pulso de volver a Industrial (climate.json pulses)
    const events = run(world, p, 1.5 / 0.04 + CLIMATE.evaluateMy);
    const three = events.find((e) => e.type === 'climate_changed' && e.at === 3);
    expect(three).toMatchObject({ up: true, cause: 'civ', stage: 'industrial' });
    expect(earns('invernadero', events)).toBe(true);

    const god = civWorld(MIDDLE, 'metals');
    for (let i = 0; i < 3; i++) heat.tapPlanet!(envOf(god.world), god.p);
    const byHand = drainEvents(god.world);
    expect(byHand.find((e) => e.type === 'climate_changed' && e.at === 3)).toMatchObject({
      cause: 'god',
    });
    expect(earns('invernadero', byHand)).toBe(false);
  });

  it('A tiempo: llega a Electrónica en +1 y el clima vuelve a 0', () => {
    const { world, p, civ } = civWorld(MIDDLE, 'industrial');
    p.climate = 1.5;
    run(world, p, CLIMATE.evaluateMy);
    expect(p.climateLevel).toBe(1);
    setStage(civ, p, 'electronic');
    const events = run(world, p, 1.5 / 0.02 + CLIMATE.evaluateMy);
    expect(events.find((e) => e.type === 'climate_changed' && e.at === 1)).toMatchObject({
      up: false,
      cause: 'civ',
      stage: 'electronic',
      peak: 1,
    });
    expect(earns('a_tiempo', events)).toBe(true);
    expect(p.climatePeak).toBeUndefined();
  });

  it('A tiempo no vale si el planeta llegó a +2 (también en una partida de antes, sin pico)', () => {
    const { world, p, civ } = civWorld(MIDDLE, 'electronic');
    p.climate = 1.5;
    p.climateLevel = 2;
    p.climateSince = world.year;
    const events = run(world, p, 1.5 / 0.02 + 2 * CLIMATE.evaluateMy);
    expect(civ.stage).toBe(stageIndex('electronic', rules));
    expect(events.find((e) => e.type === 'climate_changed' && e.at === 1)).toMatchObject({
      up: false,
      peak: 2,
    });
    expect(earns('a_tiempo', events)).toBe(false);
  });

  it('A tiempo no vale si el clima baja sin Electrónica (la vida sola lo devuelve despacio)', () => {
    const { world, p, civ } = civWorld(MIDDLE, 'metals');
    // Justo por encima del margen de hysteresisC: se pierde +1 en la primera evaluación.
    p.climate = 1.02 - (CLIMATE.hysteresisC ?? 0);
    p.climateLevel = 1;
    p.climateSince = world.year;
    expect(civ.stage).toBe(stageIndex('metals', rules));
    const events = run(world, p, 10 * CLIMATE.evaluateMy);
    expect(events.find((e) => e.type === 'climate_changed' && e.at === 1)).toMatchObject({
      up: false,
      cause: 'nature',
    });
    expect(earns('a_tiempo', events)).toBe(false);
  });

  it('Deshielo industrial: una Industrial saca a su planeta frío de −1 °C', () => {
    const { world, p } = civWorld(OUTER, 'industrial');
    p.climate = -1.1 + (CLIMATE.hysteresisC ?? 0);
    p.climateLevel = -1;
    p.climateSince = world.year;
    const events = run(world, p, CLIMATE.evaluateMy);
    expect(events.find((e) => e.type === 'climate_changed' && e.at === -1)).toMatchObject({
      up: false,
      cause: 'civ',
      stage: 'industrial',
    });
    expect(earns('deshielo_industrial', events)).toBe(true);
    // Calentarse desde 0 no es mejorar un planeta frío.
    expect(earns('invernadero', events)).toBe(false);
  });

  it('Bombero cósmico: Enfriar baja de +2 un planeta con civilización; sin ella, no', () => {
    const { world, p } = civWorld(MIDDLE, 'metals');
    p.heat = 2;
    p.climateLevel = 2;
    cool.tapPlanet!(envOf(world), p);
    const events = drainEvents(world);
    expect(events.find((e) => e.type === 'climate_changed' && e.at === 2)).toMatchObject({
      up: false,
      cause: 'god',
      hasCiv: true,
    });
    expect(earns('bombero_cosmico', events)).toBe(true);

    const bare = planetWorld(MIDDLE);
    bare.p.heat = 2;
    bare.p.climateLevel = 2;
    cool.tapPlanet!(envOf(bare.world), bare.p);
    expect(earns('bombero_cosmico', drainEvents(bare.world))).toBe(false);
  });

  it('Venus: el invernadero se dispara en un planeta con civilización; sin ella, no', () => {
    const { world, p } = civWorld(INNER, 'industrial');
    p.climate = 4.5;
    const events = run(world, p, E.runaway!.sustainMy + CLIMATE.evaluateMy);
    expect(events.find((e) => e.type === 'runaway_greenhouse')).toMatchObject({ hasCiv: true });
    expect(earns('venus', events)).toBe(true);

    const bare = planetWorld(INNER);
    bare.p.climate = 4.5;
    const alone = run(bare.world, bare.p, E.runaway!.sustainMy + CLIMATE.evaluateMy);
    expect(alone.find((e) => e.type === 'runaway_greenhouse')).toMatchObject({ hasCiv: false });
    expect(earns('venus', alone)).toBe(false);
  });

  it('Invierno largo: la vida aguanta la bola de nieve hasta que se deshiela', () => {
    const { world, p } = planetWorld(OUTER);
    p.climate = -6;
    run(world, p, CLIMATE.evaluateMy);
    expect(run(world, p, E.snowball!.sustainMy).map((e) => e.type)).toContain('snowball_started');
    p.climate = -1;
    const events = run(world, p, CLIMATE.evaluateMy);
    expect(events.find((e) => e.type === 'snowball_ended')).toMatchObject({ life: true });
    expect(earns('invierno_largo', events)).toBe(true);
    expect(earns('invierno_largo', [{ type: 'snowball_ended', life: false }])).toBe(false);
  });
});

describe('logros de las catástrofes', () => {
  it('Atlántida: una ciudad se hunde al subir el mar', () => {
    expect(earns('atlantida', [{ type: 'city_flooded', cities: 2, sunken: 1 }])).toBe(true);
    expect(earns('atlantida', [{ type: 'city_flooded', cities: 0, sunken: 0 }])).toBe(false);
  });

  it('Toba: un supervolcán que estalla solo; el del pincel no cuenta', () => {
    expect(earns('toba', [{ type: 'supervolcano', god: false, cities: 0 }])).toBe(true);
    expect(earns('toba', [{ type: 'supervolcano', god: true, cities: 0 }])).toBe(false);
  });

  it('Defensa planetaria: una civilización desvía un impacto de cinturón, no la evacuación', () => {
    const deflect = { type: 'civ_defended', kind: 'belt_impact', defense: 'deflect_home' };
    const evacuate = { type: 'civ_defended', kind: 'supervolcano', defense: 'evacuate' };
    expect(earns('defensa_planetaria', [deflect])).toBe(true);
    expect(earns('defensa_planetaria', [evacuate])).toBe(false);
  });

  it('Reciclaje: el cinturón al agujero o juntado con Atraer; vaciarse solo no cuenta', () => {
    expect(earns('reciclaje', [{ type: 'belt_swallowed' }])).toBe(true);
    expect(earns('reciclaje', [{ type: 'belt_gathered' }])).toBe(true);
    expect(earns('reciclaje', [{ type: 'belt_emptied' }])).toBe(false);
  });
});
