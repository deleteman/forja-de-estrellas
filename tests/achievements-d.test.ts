// Logros D (planetas) y el resto de C natural, evaluados sobre diarios sintéticos.
import { describe, expect, it } from 'vitest';
import achievementsJson from '../data/achievements.json';
import { AchievementTracker, type AchievementDef } from '../src/achievements/tracker';
import { rules } from '../src/rules/config';
import { stateOf } from '../src/sim/counts';
import type { SimEvent } from '../src/sim/events';
import { createWorld } from '../src/sim/world';

const defs = achievementsJson as AchievementDef[];

function tracker(counts: Record<string, number> = {}) {
  return new AchievementTracker(defs, {
    count: (n) => counts[n] ?? 0,
    state: () => 0,
  });
}

const ev = (type: string, data: Record<string, unknown> = {}, year = 0): SimEvent => ({
  type,
  year,
  ...data,
});
const born = (planetType: string, extra: Record<string, unknown> = {}) =>
  ev('planet_born', { planetType, planetClass: 'rocky', temperate: false, ...extra });
const changed = (fromType: string, planetType: string, cause: string, extra = {}) =>
  ev('planet_type_changed', { fromType, planetType, cause, temperate: false, ...extra });

function unlockedBy(events: SimEvent[], counts: Record<string, number> = {}): string[] {
  const t = tracker(counts);
  for (const e of events) t.onEvent(e);
  t.check();
  return t.unlockedList.map((u) => u.def.id);
}

describe('logros D: cada uno salta con su evento', () => {
  it.each([
    ['polvo_de_estrellas', [born('rocky')]],
    ['roca_firme', [born('lava')]],
    ['rey_de_los_planetas', [born('gas_giant', { planetClass: 'giant' })]],
    ['rey_de_los_planetas', [changed('ice_giant', 'gas_giant', 'other')]],
    ['ricitos_de_oro', [born('rocky', { temperate: true })]],
    ['ricitos_de_oro', [changed('snowball', 'rocky', 'heat', { temperate: true })]],
    ['agua', [born('ocean', { temperate: true })]],
    ['agua', [changed('rocky', 'ocean', 'comet')]],
    ['infierno', [changed('ocean', 'lava', 'red_giant')]],
    ['bola_de_nieve', [born('snowball')]],
    ['deshielo', [changed('snowball', 'lava', 'red_giant')]],
    ['diamante', [born('carbon')]],
    ['corazon_de_metal', [born('iron')]],
    ['sistema_completo', [ev('disk_formed', { planets: 8 })]],
    ['vagabundo', [ev('planet_ejected')]],
    ['luna', [ev('moon_formed')]],
  ])('%s', (id, events) => {
    expect(unlockedBy(events)).toContain(id);
  });

  it('hay 30 logros D (13 de la fase 3, 8 de choques, Vagabundo, Pangea, Archipiélago, 4 de órbitas, Ío y Deshielo lunar); ocultos Diamante y Una estrella de más', () => {
    const d = defs.filter((x) => x.category === 'D');
    expect(d).toHaveLength(30);
    expect(d.filter((x) => x.hidden).map((x) => x.id)).toEqual(['diamante', 'estrella_de_mas']);
  });

  it('deshelar con Calentar no cuenta como Deshielo: tiene que hincharse la estrella', () => {
    expect(unlockedBy([changed('snowball', 'rocky', 'heat')])).not.toContain('deshielo');
  });

  it('un gigante no es Roca firme y un sistema de 7 no es Sistema completo', () => {
    const ids = unlockedBy([
      born('gas_giant', { planetClass: 'giant' }),
      ev('disk_formed', { planets: 7 }),
    ]);
    expect(ids).not.toContain('roca_firme');
    expect(ids).not.toContain('sistema_completo');
  });

  it('Agua desbloquea el Cometa y Roca firme el Asteroide', () => {
    const t = tracker();
    t.onEvent(born('ocean', { temperate: true }));
    expect(t.hasReward('power:comet')).toBe(true);
    expect(t.hasReward('power:asteroid')).toBe(true);
  });
});

describe('logros C del resto de la tabla natural', () => {
  const elements = (zs: number[]) => zs.map((z) => ev('element_discovered', { z }));

  it('La fila de arriba pide los tres: litio, berilio y boro', () => {
    expect(unlockedBy(elements([3, 4]))).not.toContain('la_fila_de_arriba');
    expect(unlockedBy(elements([3, 4, 5]))).toContain('la_fila_de_arriba');
  });

  it('Fugaz es tocar el tecnecio; el prometio no vale', () => {
    expect(unlockedBy([ev('ephemeral_seen', { z: 61 })])).not.toContain('fugaz');
    expect(unlockedBy([ev('ephemeral_seen', { z: 43 })])).toContain('fugaz');
  });

  it('Radiactivo pide radio, radón, polonio, francio y astato', () => {
    expect(unlockedBy(elements([84, 85, 86, 87]))).not.toContain('radiactivo');
    expect(unlockedBy(elements([84, 85, 86, 87, 88]))).toContain('radiactivo');
  });

  it('Tierras raras pide los 15 lantánidos (también el prometio)', () => {
    const lanthanides = Array.from({ length: 15 }, (_, i) => 57 + i);
    expect(unlockedBy(elements(lanthanides.filter((z) => z !== 61)))).not.toContain(
      'tierras_raras',
    );
    expect(unlockedBy(elements(lanthanides))).toContain('tierras_raras');
  });

  it('Muy nobles pide los seis gases nobles naturales (el radón sale de un planeta)', () => {
    // El helio está desde el Big Bang y nunca tiene evento: cuenta por el estado del mundo.
    const world = createWorld(rules);
    const nobles = (zs: number[]) => {
      const t = new AchievementTracker(defs, {
        count: () => 0,
        state: (n) => stateOf(world, n),
      });
      for (const e of elements(zs)) t.onEvent(e);
      return t.unlockedList.map((u) => u.def.id);
    };
    expect(nobles([10, 18, 36, 54])).not.toContain('muy_nobles');
    expect(nobles([10, 18, 36, 54, 86])).toContain('muy_nobles');
    // Sin helio en el universo no saltaría.
    delete world.discovered[2];
    expect(nobles([10, 18, 36, 54, 86])).not.toContain('muy_nobles');
  });

  it('el estado element:<z> dice si el elemento ya existe', () => {
    const world = createWorld(rules);
    expect(stateOf(world, 'element:2')).toBe(1);
    expect(stateOf(world, 'element:79')).toBe(0);
    expect(stateOf(world, 'year')).toBe(world.year);
    expect(stateOf(world, 'otra_cosa')).toBe(0);
  });

  it('Todo lo natural salta con 92 elementos', () => {
    expect(unlockedBy([], { elements: 91 })).not.toContain('todo_lo_natural');
    expect(unlockedBy([], { elements: 92 })).toContain('todo_lo_natural');
  });

  it('hay 14 logros C (con los dos sintéticos de la fase 4) y Fugaz es oculto', () => {
    const c = defs.filter((x) => x.category === 'C');
    expect(c).toHaveLength(14);
    expect(c.filter((x) => x.hidden).map((x) => x.id)).toEqual(['fugaz']);
  });
});
