// Logros B (ciclo de vida) y C (tabla periódica) evaluados sobre diarios sintéticos, la forma
// within_my y el guardado del progreso.
import { describe, expect, it } from 'vitest';
import achievementsJson from '../data/achievements.json';
import { happenedWithin, evaluate } from '../src/achievements/conditions';
import { AchievementTracker, type AchievementDef } from '../src/achievements/tracker';
import type { SimEvent } from '../src/sim/events';
import { rules } from '../src/rules/config';
import { stateOf } from '../src/sim/counts';
import { createWorld } from '../src/sim/state';

const defs = achievementsJson as AchievementDef[];

const empty = createWorld(rules, 1);

function tracker(counts: Record<string, number> = {}) {
  return new AchievementTracker(defs, {
    count: (n) => counts[n] ?? 0,
    // El estado de un universo vacío (sin planetas no hay año más corto).
    state: (n) => stateOf(empty, n),
  });
}

const ev = (type: string, data: Record<string, unknown> = {}, year = 0): SimEvent => ({
  type,
  year,
  ...data,
});
const element = (z: number) => ev('element_discovered', { z });

describe('logros B: cada uno salta con su evento y no con otros', () => {
  it.each([
    ['cenizas', ev('star_died', { cause: 'nebula' })],
    ['flor_cosmica', ev('nebula')],
    ['diamante_en_bruto', ev('star_phase', { phase: 'white_dwarf' })],
    ['corazon_de_hierro', ev('iron_touched')],
    ['bum', ev('supernova', { mass: 12 })],
    ['faro', ev('star_phase', { phase: 'neutron_star', cause: 'collapse' })],
    ['oscuridad', ev('star_phase', { phase: 'black_hole', cause: 'collapse' })],
    ['glotona', ev('supernova_ia', { cause: 'accretion' })],
    ['choque_de_titanes', ev('kilonova', { pair: 'ns_ns' })],
    ['dos_en_uno', ev('merge', { kind: 'stars', fateChanged: true })],
    ['tercera_generacion', ev('star_born', { mass: 1, starType: 'sunlike', generation: 3 })],
    ['ondas', ev('black_hole_merge')],
    ['espagueti', ev('tidal_disruption')],
    ['canibal', ev('cannibal')],
  ])('%s', (id, event) => {
    const ids = tracker()
      .onEvent(event)
      .map((u) => u.def.id);
    expect(ids).toContain(id);
  });

  it('hay 21 logros B (7 de estrellas múltiples) y dos son ocultos', () => {
    const b = defs.filter((d) => d.category === 'B');
    expect(b).toHaveLength(21);
    expect(b.filter((d) => d.hidden).map((d) => d.id)).toEqual(['ondas', 'espagueti']);
  });

  it('un agujero negro de kilonova no cuenta como Oscuridad (no es colapso)', () => {
    const ids = tracker()
      .onEvent(ev('star_phase', { phase: 'black_hole', cause: 'kilonova' }))
      .map((u) => u.def.id);
    expect(ids).not.toContain('oscuridad');
  });

  it('dos enanas blancas que chocan no cuentan como Glotona', () => {
    const ids = tracker()
      .onEvent(ev('supernova_ia', { cause: 'merger' }))
      .map((u) => u.def.id);
    expect(ids).not.toContain('glotona');
  });

  it('kilonova de neutrones y agujero negro no es Choque de titanes', () => {
    const ids = tracker()
      .onEvent(ev('kilonova', { pair: 'ns_bh' }))
      .map((u) => u.def.id);
    expect(ids).not.toContain('choque_de_titanes');
  });

  it('fusionar sin cambiar el destino no es Dos en uno', () => {
    const ids = tracker()
      .onEvent(ev('merge', { kind: 'stars', fateChanged: false }))
      .map((u) => u.def.id);
    expect(ids).not.toContain('dos_en_uno');
  });

  it('una estrella de segunda generación no es Tercera generación', () => {
    const ids = tracker()
      .onEvent(ev('star_born', { generation: 2 }))
      .map((u) => u.def.id);
    expect(ids).not.toContain('tercera_generacion');
  });

  it('los logros desbloquean sus poderes', () => {
    const t = tracker();
    t.onEvent(ev('supernova'));
    t.onEvent(ev('star_phase', { phase: 'black_hole', cause: 'collapse' }));
    t.onEvent(ev('merge', { kind: 'stars', fateChanged: true }));
    expect(t.hasReward('power:supernova')).toBe(true);
    expect(t.hasReward('power:black_hole')).toBe(true);
    expect(t.hasReward('power:attract')).toBe(true);
  });
});

describe('logros C de la tabla periódica', () => {
  it('CHON necesita los tres, en cualquier orden', () => {
    const t = tracker();
    expect(t.onEvent(element(8))).toHaveLength(0);
    expect(t.onEvent(element(6))).toHaveLength(0);
    expect(t.onEvent(element(7)).map((u) => u.def.id)).toContain('chon');
  });

  it('Edad del Bronce con cobre y estaño; Edad del Hierro con hierro', () => {
    const t = tracker();
    t.onEvent(element(29));
    const ids = t.onEvent(element(50)).map((u) => u.def.id);
    expect(ids).toContain('edad_del_bronce');
    expect(t.onEvent(element(26)).map((u) => u.def.id)).toContain('edad_del_hierro');
  });

  it('Fiebre del oro con el oro', () => {
    expect(
      tracker()
        .onEvent(element(79))
        .map((u) => u.def.id),
    ).toContain('fiebre_del_oro');
  });

  it('Hasta el hierro con 26 elementos y Mitad de la tabla con 59', () => {
    const counts = { elements: 25 };
    const t = tracker(counts);
    expect(t.check().map((u) => u.def.id)).not.toContain('hasta_el_hierro');
    counts.elements = 26;
    expect(t.check().map((u) => u.def.id)).toContain('hasta_el_hierro');
    counts.elements = 59;
    expect(t.check().map((u) => u.def.id)).toContain('mitad_de_la_tabla');
  });
});

describe('forma within_my', () => {
  it('varios eventos dentro de la ventana', () => {
    expect(happenedWithin([0, 5e5, 9e5], 3, 1)).toBe(true);
    expect(happenedWithin([0, 5e5, 2e6], 3, 1)).toBe(false);
    expect(happenedWithin([0, 5e6, 5.2e6, 5.9e6], 3, 1)).toBe(true);
    expect(happenedWithin([0], 2, 1)).toBe(false);
  });

  it('el rastreador recuerda los años de cada condición', () => {
    const demolicion: AchievementDef = {
      id: 'demolicion',
      category: 'F',
      name: 'Demolición',
      hint: '',
      lesson: '',
      points: 1,
      hidden: false,
      unlocks: [],
      when: { within_my: 1, event: 'planet_destroyed', times: 3 },
    };
    const t = new AchievementTracker([demolicion], { count: () => 0, state: () => 0 });
    t.onEvent(ev('planet_destroyed', {}, 0));
    t.onEvent(ev('planet_destroyed', {}, 3e6));
    expect(t.onEvent(ev('planet_destroyed', {}, 3.5e6))).toHaveLength(0);
    expect(t.onEvent(ev('planet_destroyed', {}, 3.9e6))[0]?.def.id).toBe('demolicion');
  });

  it('se evalúa con evaluate', () => {
    const cond = { within_my: 1, event: 'x', times: 2 };
    const c = { seen: () => true, years: () => [0, 2e5], count: () => 0, state: () => 0 };
    expect(evaluate(cond, c)).toBe(true);
  });
});

describe('guardar el progreso de logros', () => {
  it('ida y vuelta: logros, recompensas y condiciones a medias', () => {
    const a = tracker();
    a.onEvent(ev('supernova', {}, 100));
    a.onEvent(element(29)); // media Edad del Bronce
    const state = JSON.parse(JSON.stringify(a.toState()));

    const b = tracker();
    b.restore(state);
    expect(b.isUnlocked('bum')).toBe(true);
    expect(b.unlockOf('bum')?.year).toBe(100);
    expect(b.hasReward('power:supernova')).toBe(true);
    expect(b.onEvent(element(50)).map((u) => u.def.id)).toContain('edad_del_bronce');
    expect(b.points).toBe(a.points + 1);
  });

  it('ignora logros guardados que ya no existen', () => {
    const t = tracker();
    t.restore({ unlocked: [{ id: 'no_existe', year: 0, altered: false }], seen: [], years: {} });
    expect(t.unlockedList).toHaveLength(0);
  });
});
