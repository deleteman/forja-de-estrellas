// La historia del planeta en su propia pestaña de la ficha: completa, lo más reciente primero y
// en páginas que caben en la ficha.
import { describe, expect, it } from 'vitest';
import { rules } from '../src/rules/config';
import { COMPOSITION_LENGTH } from '../src/rules/groups';
import { measureText } from '../src/render/font';
import { HISTORY_LINE, historyPages, historyText } from '../src/render/ui/planetHistory';
import {
  drawPlanetSheet,
  historySheetH,
  planetSheetFit,
  planetTab,
  setPlanetTab,
} from '../src/render/ui/planetSheet';
import { SHEET, sheetMaxH } from '../src/render/ui/hud';
import { UiFrame } from '../src/render/ui/widgets';
import {
  HISTORY_KEPT,
  formPlanets,
  rememberPlanet,
  type Planet,
  type PlanetHistory,
} from '../src/sim/planets';
import { addStar, createWorld, drainEvents } from '../src/sim/world';
import type { Body } from '../src/sim/bodies';

function withPlanet(): { s: Body; p: Planet; p2: Planet } {
  const world = createWorld(rules, 5);
  const composition = new Array<number>(COMPOSITION_LENGTH).fill(0);
  composition[0] = 70;
  composition[3] = 10;
  composition[4] = 10;
  const s = addStar(world, { mass: 1, x: 40, y: 30, composition }, rules);
  const [p, p2] = formPlanets(world, rules, s, 2);
  drainEvents(world);
  return { s, p: p!, p2: p2! };
}

/** Un contexto que acepta cualquier llamada y no dibuja nada. */
function fakeCtx(): CanvasRenderingContext2D {
  const state: Record<string | symbol, unknown> = { fillStyle: '' };
  return new Proxy(state, {
    get: (t, k) => (k in t ? t[k] : () => undefined),
    set: (t, k, v) => ((t[k] = v), true),
  }) as unknown as CanvasRenderingContext2D;
}

function draw(p: Planet, s: Body): UiFrame {
  const ui = new UiFrame();
  const noop = () => undefined;
  drawPlanetSheet(fakeCtx(), ui, p, s, rules, null, null, 0, {
    onClose: noop,
    onName: noop,
    onNameCiv: noop,
  });
  return ui;
}

function press(ui: UiFrame, id: string): void {
  const b = ui.buttons.find((x) => x.id === id);
  expect(b, id).toBeDefined();
  b!.onPress();
}

/** Muchas entradas variadas, del año 0 en adelante. */
function longHistory(n: number): PlanetHistory[] {
  const kinds: PlanetHistory[] = [
    { year: 0, kind: 'comet' },
    { year: 0, kind: 'impact', value: 'eject' },
    { year: 0, kind: 'asteroid', value: 92 },
    { year: 0, kind: 'type', value: 'ocean' },
  ];
  return Array.from({ length: n }, (_, i) => ({ ...kinds[i % kinds.length]!, year: i * 1e7 }));
}

describe('historia del planeta: páginas', () => {
  it('va de lo más reciente a lo más viejo y no se pasa de ancho', () => {
    const history = longHistory(10);
    const width = SHEET.w - 12;
    const pages = historyPages(history, width, 6);
    const firsts = pages.flat().filter((l) => l.year !== null);
    expect(firsts).toHaveLength(10);
    expect(historyText(history[9]!).startsWith(firsts[0]!.text)).toBe(true);
    // El primer año que se ve es el último que pasó.
    expect(firsts[0]!.year).toContain('90');
    for (const line of pages.flat()) {
      const full = line.year !== null ? `${line.year}: ${line.text}` : line.text;
      expect(measureText(full)).toBeLessThanOrEqual(width);
    }
    for (const page of pages) expect(page.length).toBeLessThanOrEqual(6);
  });

  it('no parte una entrada entre dos páginas si cabe entera en una', () => {
    const pages = historyPages(longHistory(12), 60, 5);
    for (const page of pages) expect(page[0]!.year, JSON.stringify(page)).not.toBeNull();
    expect(pages.flat().filter((l) => l.year !== null)).toHaveLength(12);
  });

  it('sin historia hay una página vacía', () => {
    expect(historyPages([], 100, 5)).toEqual([[]]);
  });

  it('no rehace las páginas mientras la historia no cambia, y sí cuando cambia', () => {
    const history = longHistory(8);
    const a = historyPages(history, 100, 5);
    expect(historyPages(history, 100, 5)).toBe(a);
    // Otro alto de página: otras páginas.
    expect(historyPages(history, 100, 4)).not.toBe(a);
    history.push({ year: 1e9, kind: 'comet' });
    const b = historyPages(history, 100, 5);
    expect(b).not.toBe(a);
    expect(b.flat().filter((l) => l.year !== null)).toHaveLength(9);
    // Al llenarse, entra una nueva y sale una vieja: la longitud no cambia pero sí la última.
    history.shift();
    history.push({ year: 2e9, kind: 'moon' });
    const c = historyPages(history, 100, 5);
    expect(c).not.toBe(b);
    expect(historyText(history.at(-1)!).startsWith(c[0]![0]!.text)).toBe(true);
  });
});

describe('historia del planeta: lo que se guarda', () => {
  it('guarda hasta HISTORY_KEPT entradas y nunca olvida el nacimiento', () => {
    const { p } = withPlanet();
    expect(p.history[0]?.kind).toBe('born');
    for (let i = 0; i < HISTORY_KEPT + 20; i++) rememberPlanet(p, { year: i, kind: 'comet' });
    expect(p.history).toHaveLength(HISTORY_KEPT);
    expect(p.history[0]?.kind).toBe('born');
    expect(p.history.at(-1)).toMatchObject({ year: HISTORY_KEPT + 19 });
    expect(p.history[1]).toMatchObject({ year: 21 });
  });
});

describe('historia del planeta: pestaña de la ficha', () => {
  it('la ficha abre en «Ficha» y la pestaña Historia se elige tocándola', () => {
    const { s, p } = withPlanet();
    const ui = draw(p, s);
    expect(planetTab(p.id)).toBe('data');
    expect(ui.buttons.some((b) => b.id === 'sheet:history:next')).toBe(false);
    press(ui, 'sheet:tab:history');
    expect(planetTab(p.id)).toBe('history');
    press(draw(p, s), 'sheet:tab:data');
    expect(planetTab(p.id)).toBe('data');
  });

  it('con mucha historia se pasa de página, sin salir del principio ni del final', () => {
    const { s, p } = withPlanet();
    p.history = longHistory(HISTORY_KEPT);
    setPlanetTab(p.id, 'history');
    let ui = draw(p, s);
    press(ui, 'sheet:history:prev');
    for (let i = 0; i < 100; i++) {
      ui = draw(p, s);
      press(ui, 'sheet:history:next');
    }
    // En la última página: la ficha sigue dibujándose bien y «atrás» funciona.
    ui = draw(p, s);
    press(ui, 'sheet:history:prev');
    expect(ui.buttons.some((b) => b.id === 'sheet:history:next')).toBe(true);
  });

  it('cambiar de planeta vuelve a la pestaña Ficha', () => {
    const { s, p, p2 } = withPlanet();
    setPlanetTab(p.id, 'history');
    draw(p2, s);
    expect(planetTab(p2.id)).toBe('data');
    expect(planetTab(p.id)).toBe('data');
  });

  it('la pestaña Historia usa el alto de la ficha y, si no basta, el máximo', () => {
    const fit = planetSheetFit(5, 0, 1, sheetMaxH());
    expect(historySheetH(longHistory(2), fit.h, sheetMaxH())).toBe(fit.h);
    expect(historySheetH(longHistory(HISTORY_KEPT), fit.h, sheetMaxH())).toBe(
      Math.max(fit.h, sheetMaxH()),
    );
    // En la ficha más baja caben al menos unas líneas de historia.
    expect(Math.floor((fit.h - 40) / HISTORY_LINE)).toBeGreaterThanOrEqual(5);
  });
});
