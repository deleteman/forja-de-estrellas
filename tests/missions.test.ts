// Misiones (GDD 11): las tres más cercanas a lo que pasa, sin ocultos ni conseguidos; el botón y
// el panel caben; y los eventos de logros que no salen de la simulación.
import { describe, expect, it, vi } from 'vitest';
import achievementsJson from '../data/achievements.json';
import { MISSION_COUNT, eventTypesOf, pickMissions } from '../src/achievements/missions';
import type { AchievementDef } from '../src/achievements/tracker';
import { MissionMode } from '../src/gameMissions';
import { AchievementTracker } from '../src/achievements/tracker';
import { missionsLayout } from '../src/render/ui/missionsPanel';
import { challengeStripLayout, TIME_BAR_RIGHT } from '../src/render/ui/challengeStrip';
import { PeriodicTableScreen } from '../src/render/screens/periodicTable';
import type { SimEvent } from '../src/sim/events';
import { shareWorld } from '../src/share/menuActions';
import { rules } from '../src/rules/config';
import { createWorld } from '../src/sim/world';

const defs = achievementsJson as AchievementDef[];
const none = () => false;

describe('qué misiones salen', () => {
  it('siempre tres, sin ocultos ni conseguidos', () => {
    const got = new Set(defs.slice(0, 20).map((d) => d.id));
    const list = pickMissions(defs, (id) => got.has(id), null);
    expect(list).toHaveLength(MISSION_COUNT);
    for (const d of list) {
      expect(d.hidden).toBe(false);
      expect(got.has(d.id)).toBe(false);
    }
  });

  it('sin nada que mirar, las que dan menos polvo', () => {
    const list = pickMissions(defs, none, null);
    const min = Math.min(...defs.filter((d) => !d.hidden).map((d) => d.points));
    expect(list.every((d) => d.points === min)).toBe(true);
  });

  it('tras una supernova, primero los logros que miran supernovas', () => {
    const list = pickMissions(defs, none, 'supernova');
    expect(list.length).toBe(3);
    const first = list[0]!;
    expect(eventTypesOf(first)).toContain('supernova');
  });

  it('si ya no quedan de ese evento, siguen los de su categoría', () => {
    const watching = defs.filter((d) => eventTypesOf(d).includes('supernova'));
    const got = new Set(watching.map((d) => d.id));
    const cats = new Set(watching.map((d) => d.category));
    const list = pickMissions(defs, (id) => got.has(id), 'supernova');
    expect(cats.has(list[0]!.category)).toBe(true);
  });

  it('en el juego recuerda el último evento que mira algún logro', () => {
    const tracker = new AchievementTracker(defs, { count: () => 0, state: () => 0 });
    const m = new MissionMode(tracker);
    m.onEvent({ type: 'kilonova', year: 0 } as SimEvent);
    m.onEvent({ type: 'algo_que_no_mira_nadie', year: 0 } as SimEvent);
    expect(m.lastEvent).toBe('kilonova');
    expect(eventTypesOf(m.list()[0]!)).toContain('kilonova');
  });
});

describe('botón y panel', () => {
  it.each([384, 640])(
    'el botón va a la izquierda del Menú y el panel no llega a los laterales (%i)',
    (w) => {
      const { button, panel, rows } = missionsLayout(3, w);
      const menuX = w - 32 - 2;
      expect(button.x + button.w).toBeLessThanOrEqual(menuX);
      expect(button.x).toBeGreaterThan(TIME_BAR_RIGHT);
      expect(panel.x + panel.w).toBeLessThanOrEqual(menuX);
      expect(panel.y).toBeGreaterThan(button.y + button.h);
      for (const r of rows) expect(r.y + r.h).toBeLessThanOrEqual(panel.y + panel.h);
    },
  );

  it('acabado un reto, su franja va antes del botón Misiones', () => {
    const { button } = missionsLayout(0, 640);
    const { panel } = challengeStripLayout(3, 640, button.x - 2);
    expect(panel.x + panel.w).toBeLessThan(button.x);
  });
});

describe('eventos que no salen de la simulación', () => {
  it('abrir la ficha de un elemento avisa (logro Cronista); cerrarla no', () => {
    const table = new PeriodicTableScreen();
    const read: number[] = [];
    table.onRead = (z) => read.push(z);
    table.select(26);
    table.select(26);
    table.select(79);
    expect(read).toEqual([26, 79]);
    expect(table.selected).toBe(79);
  });

  it('compartir un universo avisa (logro Arquitecto); cancelar el nombre no', async () => {
    let shared = 0;
    const host = {
      world: createWorld(rules, 1),
      baseRules: rules,
      codeUi: { show: () => {}, ask: async () => null },
      notify: () => {},
      replaceWorld: () => {},
      shared: () => shared++,
    };
    vi.stubGlobal('window', { prompt: () => null });
    await shareWorld(host);
    expect(shared).toBe(0);
    vi.stubGlobal('window', { prompt: () => 'Mi rincón' });
    await shareWorld(host);
    expect(shared).toBe(1);
    vi.unstubAllGlobals();
  });
});
