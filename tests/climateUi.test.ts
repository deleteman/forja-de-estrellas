// Fase 9, interfaz del clima: la línea «Clima: +2 °C ↑» de la ficha, la población en rojo de la
// pestaña Vida, el aviso a +2 °C y el diario que junta las catástrofes de cada planeta.
import { describe, expect, it } from 'vitest';
import { Chronicle, templateFor } from '../src/journal/chronicle';
import { journalText } from '../src/journal/text';
import { CLIMATE, climateTrend, climateWarns, driverFor } from '../src/rules/climate';
import { rules } from '../src/rules/config';
import { COMPOSITION_LENGTH } from '../src/rules/groups';
import { stageIndex } from '../src/rules/life';
import { glyphKey } from '../src/render/font';
import {
  CLIMATE_COLD,
  CLIMATE_WARM,
  climateDegrees,
  climateLine,
  climateNotice,
  climateRowText,
} from '../src/render/ui/climateText';
import { hazardNotes, populationLossNote } from '../src/render/ui/hazardText';
import { lifeRows } from '../src/render/ui/lifeTab';
import { THEME } from '../src/render/ui/widgets';
import type { Body } from '../src/sim/bodies';
import { createCiv } from '../src/sim/civ';
import { evaluateClimate } from '../src/sim/climate';
import type { SimEvent } from '../src/sim/events';
import { startLife } from '../src/sim/lifeState';
import { formPlanets, reclassify, type Planet } from '../src/sim/planets';
import { addStar, createWorld, drainEvents, type World } from '../src/sim/world';

const MY = 1e6;

function earthLike(): { world: World; star: Body; p: Planet } {
  const world = createWorld(rules, 1);
  const composition = new Array<number>(COMPOSITION_LENGTH).fill(0);
  composition[0] = 70;
  composition[3] = 2;
  composition[4] = 2;
  const star = addStar(world, { mass: 1, x: 40, y: 30, composition }, rules);
  const p = formPlanets(world, rules, star, 1)[0]!;
  p.cls = 'rocky';
  p.distance = 1;
  p.mass = 1;
  p.bars = { iron: 0.3, rock: 0.55, water: 0.1, gases: 0.01, carbon: 0.04 };
  reclassify(world, rules, p, star);
  drainEvents(world);
  return { world, star, p };
}

function industrial(): { world: World; star: Body; p: Planet } {
  const out = earthLike();
  startLife(out.world, out.p, out.star);
  const civ = createCiv(out.world, rules, out.p, out.star)!;
  civ.stage = stageIndex('industrial', rules);
  return out;
}

describe('la flecha de la tendencia', () => {
  it('la industria sube el clima hasta su tope; sin civilización vuelve hacia 0', () => {
    const ind = driverFor('industrial', rules);
    const none = driverFor(null, rules);
    expect(climateTrend(1, ind)).toBe(1);
    expect(climateTrend(ind.cap!, ind)).toBe(0);
    expect(climateTrend(2, none)).toBe(-1);
    expect(climateTrend(-2, none)).toBe(1);
    expect(climateTrend(0, none)).toBe(0);
  });
});

describe('la línea de la ficha', () => {
  it('se escribe con signo, un decimal y la flecha', () => {
    expect(climateRowText(2, 1)).toBe('+2 °C ↑');
    expect(climateRowText(-1.46, -1)).toBe('−1,5 °C ↓');
    expect(climateRowText(0.02, 0)).toBe('0 °C');
    expect(climateDegrees(-3)).toBe('−3 °C');
  });

  it('la fuente tiene las flechas y el signo menos', () => {
    for (const ch of ['↑', '↓', '−']) expect(glyphKey(ch)).toBe(ch);
  });

  it('un planeta sin clima ni civilización no tiene línea', () => {
    const { world, p } = earthLike();
    expect(climateLine(world, rules, p)).toBeNull();
  });

  it('con una civilización industrial sale aunque esté en 0, subiendo', () => {
    const { world, p } = industrial();
    expect(climateLine(world, rules, p)).toEqual({ text: '0 °C ↑', color: THEME.text });
    p.climate = 2.3;
    p.climateLevel = 2;
    expect(climateLine(world, rules, p)).toEqual({ text: '+2,3 °C ↑', color: CLIMATE_WARM });
  });

  it('el frío se ve azul y, sin civilización, vuelve hacia 0 (flecha arriba)', () => {
    const { world, p } = earthLike();
    p.climate = -2;
    expect(climateLine(world, rules, p)).toEqual({ text: '−2 °C ↑', color: CLIMATE_COLD });
  });

  it('Calentar cuenta en la línea (un escalón = 1 °C)', () => {
    const { world, p } = earthLike();
    p.heat = 1;
    expect(climateLine(world, rules, p)?.text).toBe('+1 °C');
  });
});

describe('la población que baja', () => {
  it('a +3 °C la ficha y la pestaña Vida dicen −25 % por el clima', () => {
    const { world, p } = industrial();
    const before = lifeRows(world, rules, p, null, 0).length;
    expect(populationLossNote(world, p)).toBeNull();
    p.climate = 3;
    p.climateLevel = 3;
    expect(populationLossNote(world, p)).toBe('−25 %: el clima');
    expect(hazardNotes(world, rules, p)).toContain('Población −25 %: el clima');
    // Una fila más: «Baja −25 %: el clima», en rojo como la población.
    expect(lifeRows(world, rules, p, null, 0)).toHaveLength(before + 1);
  });
});

describe('el aviso a +2 °C', () => {
  it('solo al subir a warnAtC con civilización', () => {
    expect(CLIMATE.warnAtC).toBe(2);
    expect(climateWarns(2, true, true)).toBe(true);
    expect(climateWarns(2, false, true)).toBe(false);
    expect(climateWarns(2, true, false)).toBe(false);
    expect(climateWarns(1, true, true)).toBe(false);
  });

  it('el evento de la simulación da el aviso con el nombre del planeta', () => {
    const { world, p } = industrial();
    p.climate = 1.5;
    evaluateClimate(world, rules, p, 25 * MY);
    const events = drainEvents(world).filter((e) => e.type === 'climate_changed');
    const notices = events.map((e) => climateNotice(e)).filter(Boolean);
    expect(notices).toHaveLength(1);
    expect(notices[0]).toContain(String(events.at(-1)!.planet));
    expect(notices[0]).toContain('+2 °C');
  });
});

const ev = (type: string, data: Record<string, unknown> = {}): SimEvent => ({
  type,
  year: 0,
  ...data,
});

describe('el diario', () => {
  it('las catástrofes y el clima con civilización tienen plantilla', () => {
    for (const type of ['bombardment_started', 'supervolcano', 'belt_impact', 'flash_melt']) {
      expect(templateFor(ev(type, { id: 1 }))?.group).toBe('catastrophe');
    }
    expect(templateFor(ev('climate_changed', { hasCiv: true, up: true }))).toBeDefined();
    expect(templateFor(ev('climate_changed', { hasCiv: false, up: true }))).toBeUndefined();
    const text = journalText(ev('climate_changed', { hasCiv: true, up: true, at: 2, planet: 'Isla' }), rules);
    expect(text).toBe('El clima de Isla llega a +2 °C');
  });

  it('las catástrofes de un mismo planeta se juntan en una entrada, la más nueva arriba', () => {
    const c = new Chronicle();
    c.add(ev('supervolcano', { id: 1, planet: 'Isla' }));
    c.add(ev('star_born', { name: 'Sol', starType: 'yellow_dwarf' }));
    c.add(ev('belt_impact', { id: 2, planet: 'Roca' }));
    c.add(ev('belt_impact', { id: 1, planet: 'Isla' }));
    c.add(ev('flash_melt', { id: 1, planet: 'Isla' }));
    const list = c.entries();
    expect(list.map((e) => e.type)).toEqual(['flash_melt', 'belt_impact', 'star_born']);
    expect(list[0]!.grouped).toBe(2);
    expect(journalText(list[0]!, rules)).toBe('Deshielo brusco en Isla: el mar sube de golpe (y 2 más)');
    expect(list[1]!.grouped).toBeUndefined();
  });

  it('no cambia el evento del bus y al cargar se queda igual', () => {
    const c = new Chronicle();
    const first = ev('supervolcano', { id: 1, planet: 'Isla' });
    const second = ev('belt_impact', { id: 1, planet: 'Isla' });
    c.add(first);
    c.add(second);
    expect(second.grouped).toBeUndefined();
    const again = new Chronicle();
    again.restore(c.toState());
    expect(again.entries()).toEqual(c.entries());
  });
});
