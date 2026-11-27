// Clima de los planetas (fase 9, anexo 1 § 3): qué lo mueve, los umbrales y sus efectos (tabla
// registrada) y la simulación que lo evalúa cada 10 millones de años y lo apunta en la historia.
import { describe, expect, it } from 'vitest';
import climateJson from '../data/climate.json';
import {
  CLIMATE,
  activeOffsets,
  addOffset,
  climateEffects,
  climateLevel,
  crossedThresholds,
  driftClimate,
  driverFor,
  pushTrend,
  thresholdEffects,
} from '../src/rules/climate';
import { CLIMATE_EFFECT_KINDS } from '../src/rules/climate/registry';
import { rules } from '../src/rules/config';
import { COMPOSITION_LENGTH } from '../src/rules/groups';
import { stageIndex } from '../src/rules/life';
import { climateHistoryText, historyText } from '../src/render/ui/planetHistory';
import type { Body } from '../src/sim/bodies';
import { createCiv } from '../src/sim/civ';
import { evaluateClimate, updateClimate } from '../src/sim/climate';
import { startLife } from '../src/sim/lifeState';
import { formPlanets, planetClimate, reclassify, type Planet } from '../src/sim/planets';
import { addStar, createWorld, drainEvents, emit, type World } from '../src/sim/world';

const MY = 1e6;
const drivers = Object.fromEntries(CLIMATE.drivers.map((d) => [d.from ?? 'none', d]));

function sun(world: World): Body {
  const composition = new Array<number>(COMPOSITION_LENGTH).fill(0);
  composition[0] = 70;
  composition[3] = 2;
  composition[4] = 2;
  return addStar(world, { mass: 1, x: 40, y: 30, composition }, rules);
}

function earthLike(): { world: World; star: Body; p: Planet } {
  const world = createWorld(rules, 1);
  const star = sun(world);
  const p = formPlanets(world, rules, star, 1)[0]!;
  p.cls = 'rocky';
  p.distance = 1;
  p.mass = 1;
  p.bars = { iron: 0.3, rock: 0.55, water: 0.1, gases: 0.01, carbon: 0.04 };
  reclassify(world, rules, p, star);
  drainEvents(world);
  return { world, star, p };
}

describe('qué mueve el clima', () => {
  it('cada etapa usa el driver de la última «desde» alcanzada', () => {
    expect(driverFor(null, rules)).toBe(drivers.none);
    expect(driverFor('metals', rules)).toBe(drivers.none);
    expect(driverFor('industrial', rules)).toBe(drivers.industrial);
    expect(driverFor('atom', rules)).toBe(drivers.electronic);
    expect(driverFor('galactic', rules)).toBe(drivers.interstellar);
  });

  it('la etapa Industrial sube 1 °C cada 25 millones de años, hasta +4', () => {
    const d = drivers.industrial!;
    expect(driftClimate(1, d, (1 / d.warmPerMy!) * MY)).toBeCloseTo(2, 6);
    expect(driftClimate(3.9, d, 100 * MY)).toBe(d.cap);
  });

  it('Electrónica enfría hacia 0 sin pasarse; sin civilización vuelve despacio', () => {
    const e = drivers.electronic!;
    expect(driftClimate(2, e, 50 * MY)).toBeCloseTo(2 - e.towardZeroPerMy! * 50, 6);
    expect(driftClimate(0.3, e, 500 * MY)).toBe(0);
    expect(driftClimate(-2, e, 500 * MY)).toBe(0);
    expect(driftClimate(2, drivers.none!, 200 * MY)).toBeCloseTo(1, 6);
  });

  it('Interestelar lo fija en 0 en 10 millones de años desde +4', () => {
    expect(driftClimate(4, drivers.interstellar!, 10 * MY)).toBe(0);
  });

  it('los desvíos con la misma clave se renuevan, no se apilan, y se acaban', () => {
    let o = addOffset([], 'volcano', -1, 50 * MY);
    o = addOffset(o, 'volcano', -1, 60 * MY);
    expect(o).toEqual([{ key: 'volcano', deltaC: -1, until: 60 * MY }]);
    expect(activeOffsets(o, 60 * MY)).toEqual([]);
    expect(pushTrend(3.5, 1, 4)).toBe(4);
    expect(pushTrend(4, 1, 4)).toBe(4);
  });
});

describe('umbrales', () => {
  it('el nivel es el umbral más lejano alcanzado', () => {
    expect(climateLevel(0.9)).toBe(0);
    expect(climateLevel(2.7)).toBe(2);
    expect(climateLevel(-1)).toBe(-1);
    expect(climateLevel(9)).toBe(4);
  });

  it('cruzar varios umbrales los da todos, en orden, con su sentido', () => {
    expect(crossedThresholds(0, 2.5)).toEqual([
      { at: 1, up: true },
      { at: 2, up: true },
    ]);
    expect(crossedThresholds(3, 1.5)).toEqual([
      { at: 3, up: false },
      { at: 2, up: false },
    ]);
    expect(crossedThresholds(1, -1)).toEqual([
      { at: 1, up: false },
      { at: -1, up: true },
    ]);
  });

  it('cada efecto de climate.json tiene un tipo registrado y cada umbral efectos que existen', () => {
    for (const spec of Object.values(climateJson.effects)) {
      expect(CLIMATE_EFFECT_KINDS[spec.kind], spec.kind).toBeDefined();
    }
    for (const t of climateJson.thresholds) {
      for (const id of t.effects) expect(climateJson.effects, id).toHaveProperty(id);
    }
  });

  // Cada umbral dispara exactamente sus efectos (más los de los umbrales de antes).
  it.each([
    [0, { caps: 1, sea: 0, coastLost: false, popFactor: 1, biomes: 0, harvest: [] }],
    [1, { caps: 0.5, sea: 0, coastLost: false, popFactor: 1, biomes: 1, harvest: [] }],
    [2, { caps: 0, sea: 1, coastLost: true, popFactor: 1, biomes: 2, harvest: [] }],
    [3, { caps: 0, sea: 1, coastLost: true, popFactor: 0.75, biomes: 3, harvest: ['warm'] }],
    [4, { caps: 0, sea: 2, coastLost: true, popFactor: 0.75, biomes: 4, harvest: ['warm'] }],
    [-1, { caps: 1.5, sea: 0, coastLost: false, popFactor: 1, biomes: 1, harvest: [] }],
    [-2, { caps: 2.5, sea: -1, coastLost: false, popFactor: 0.75, biomes: 2, harvest: [] }],
    [-3, { caps: 5, sea: -2, coastLost: false, popFactor: 0.75, biomes: 3, harvest: [] }],
  ])('a %s °C', (at, want) => {
    const e = climateEffects(at);
    expect(e.caps).toBe(want.caps);
    expect(e.sea).toBe(want.sea);
    expect(e.coastLost).toBe(want.coastLost);
    expect(e.popFactor).toBeCloseTo(want.popFactor, 6);
    expect(e.biomes).toHaveLength(want.biomes);
    expect(e.harvestLost).toEqual(want.harvest);
  });

  it('+2 °C pasa el pasto a desierto en la franja cálida', () => {
    expect(climateEffects(2).biomes).toContainEqual({ from: 'grass', to: 'desert', band: 'warm' });
  });
});

describe('en la simulación', () => {
  it('el clima se suma a la temperatura, grado a grado', () => {
    const { world, star, p } = earthLike();
    const before = planetClimate(p, star, rules).tempK;
    p.climate = 2;
    expect(planetClimate(p, star, rules).tempK).toBeCloseTo(before + 2, 6);
    p.climateOffsets = [{ key: 'volcano', deltaC: -1, until: world.year + 50 * MY }];
    expect(planetClimate(p, star, rules).tempK).toBeCloseTo(before + 1, 6);
  });

  it('una civilización que entra en Industrial suma 1 °C y sigue calentando: a +2 se apunta', () => {
    const { world, star, p } = earthLike();
    startLife(world, p, star);
    const civ = createCiv(world, rules, p, star)!;
    civ.stage = stageIndex('industrial', rules);
    emit(world, { type: 'civ_stage', id: p.id, stage: 'industrial', up: true });
    updateClimate(world, rules, 0);
    expect(p.climate).toBe(1);
    drainEvents(world);
    // 25 M años más de industria = +2 °C: la evaluación apunta los dos umbrales cruzados.
    const crossed = evaluateClimate(world, rules, p, 25 * MY);
    expect(p.climate).toBeCloseTo(2, 6);
    expect(crossed).toEqual([
      { at: 1, up: true },
      { at: 2, up: true },
    ]);
    const ev = drainEvents(world).filter((e) => e.type === 'climate_changed');
    expect(ev.map((e) => e.at)).toEqual([1, 2]);
    expect(ev[1]).toMatchObject({ up: true, hasCiv: true, effects: thresholdEffects(2) });
    // (Después vienen el mar que sube y las ciudades hundidas: tests/climateSurface.test.ts.)
    const last = p.history.filter((h) => h.kind === 'climate').pop()!;
    expect(last).toMatchObject({ kind: 'climate', value: 2, from: 'up' });
    expect(historyText(last)).toBe('el clima llega a +2 °C');
  });

  it('bajar de etapa (de Electrónica a Industrial) no vuelve a sumar el grado de entrada', () => {
    const { world, p } = earthLike();
    emit(world, { type: 'civ_stage', id: p.id, stage: 'industrial', up: false });
    updateClimate(world, rules, 0);
    expect(p.climate ?? 0).toBe(0);
  });

  it('un volcán enfría 1 °C durante 50 millones de años y luego se pasa', () => {
    const { world, p } = earthLike();
    emit(world, { type: 'surface_edited', id: p.id, tool: 'volcano' });
    updateClimate(world, rules, 0);
    expect(p.climateOffsets).toHaveLength(1);
    expect(evaluateClimate(world, rules, p, 10 * MY)).toEqual([{ at: -1, up: true }]);
    world.year += 50 * MY;
    expect(evaluateClimate(world, rules, p, 10 * MY)).toEqual([{ at: -1, up: false }]);
    expect(p.climateOffsets).toBeUndefined();
    expect(climateHistoryText(-1, false)).toBe('el clima vuelve de -1 °C');
  });

  it('solo evalúa cada evaluateMy millones de años', () => {
    const { world, p } = earthLike();
    p.climate = 1.5;
    updateClimate(world, rules, (CLIMATE.evaluateMy - 1) * MY);
    expect(p.climateLevel).toBeUndefined();
    updateClimate(world, rules, 1 * MY);
    expect(p.climateLevel).toBe(1);
  });

  it('un planeta sin clima ni civilización no cambia ni apunta nada', () => {
    const { world, p } = earthLike();
    expect(evaluateClimate(world, rules, p, 100 * MY)).toEqual([]);
    expect(p.climate).toBeUndefined();
  });
});
