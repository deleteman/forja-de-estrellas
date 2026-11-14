// Que nada de la interfaz se salga de la pantalla, se solape o corte su texto.
import { describe, expect, it } from 'vitest';
import {
  CATEGORIES,
  POWERS,
  categoriesFor,
  powersIn,
  type CategoryInfo,
} from '../src/input/powers/registry';
import { measureText } from '../src/render/font';
import { VIEW_H, VIEW_W } from '../src/render/screen';
import { pickerPages, pickerPerPage, pickerTile } from '../src/render/screens/elementPicker';
import {
  BAR_BUTTON,
  SHEET,
  barTipRect,
  barTop,
  powerBarLayout,
  sheetMaxH,
} from '../src/render/ui/hud';
import { planetSheetFit } from '../src/render/ui/planetSheet';
import { MIN_BUTTON, fitLabel, type Rect } from '../src/render/ui/widgets';

const inside = (r: Rect) => r.x >= 0 && r.y >= 0 && r.x + r.w <= VIEW_W && r.y + r.h <= VIEW_H;
const overlap = (a: Rect, b: Rect) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** Cuántas pestañas se ven con esta abierta (la del editor solo sale en el editor). */
const shownTabs = (c: CategoryInfo) => categoriesFor(!!c.editorOnly).length;

/** Las `n` pestañas de la barra (a la izquierda de los poderes). */
const tabRects = (n: number): Rect[] =>
  Array.from({ length: n }, (_, i) => ({
    x: 2 + i * (BAR_BUTTON + 1),
    y: barTop(),
    w: BAR_BUTTON,
    h: BAR_BUTTON,
  }));

describe('barra de poderes', () => {
  it.each(CATEGORIES.map((c) => [c.id, c]))(
    'pestaña %s: todo dentro de la pantalla y sin solaparse',
    (id, c) => {
      const powers = powersIn(id as never);
      const layout = powerBarLayout(powers.length, shownTabs(c as CategoryInfo), 0);
      const rects = [...layout.slots.map((s) => s.rect), ...(layout.pager ? [layout.pager] : [])];
      for (const r of rects) {
        expect(inside(r), JSON.stringify(r)).toBe(true);
        expect(r.w).toBeGreaterThanOrEqual(BAR_BUTTON);
        for (const t of tabRects(shownTabs(c as CategoryInfo))) expect(overlap(r, t)).toBe(false);
      }
      for (let i = 0; i < rects.length; i++) {
        for (let j = i + 1; j < rects.length; j++)
          expect(overlap(rects[i]!, rects[j]!)).toBe(false);
      }
    },
  );

  it('las pestañas de hoy caben sin páginas', () => {
    for (const c of CATEGORIES) {
      const n = powersIn(c.id).length;
      expect(powerBarLayout(n, shownTabs(c), 0).pager, c.id).toBeNull();
    }
  });

  it('al tocar un poder su nombre sale entero encima del botón, sin salirse de la pantalla', () => {
    for (const c of CATEGORIES) {
      const powers = powersIn(c.id);
      const { slots } = powerBarLayout(powers.length, shownTabs(c), 0);
      for (const { index, rect } of slots) {
        const p = powers[index]!;
        const tip = barTipRect(rect, p.label);
        expect(inside(tip), p.id).toBe(true);
        expect(tip.y + tip.h).toBeLessThanOrEqual(rect.y);
        expect(tip.w).toBeGreaterThanOrEqual(measureText(p.label));
      }
    }
  });

  it('los botones de la barra son de BAR_BUTTON (solo icono) y la barra deja libre lo de encima', () => {
    expect(BAR_BUTTON).toBe(26);
    const { slots } = powerBarLayout(3, CATEGORIES.length, 0);
    for (const s of slots) expect([s.rect.w, s.rect.h]).toEqual([BAR_BUTTON, BAR_BUTTON]);
    expect(barTop()).toBe(VIEW_H - BAR_BUTTON - 2);
  });

  it('los nombres cortos tienen 7 letras como mucho (caben en un botón de 32 a 36 px)', () => {
    for (const p of POWERS) if (p.short) expect([...p.short].length, p.id).toBeLessThanOrEqual(7);
  });

  it('con muchos poderes van por páginas y se llega a todos', () => {
    const n = 11;
    const first = powerBarLayout(n, CATEGORIES.length, 0);
    expect(first.pager).not.toBeNull();
    expect(inside(first.pager!)).toBe(true);
    const seen = new Set<number>();
    for (let page = 0; page < first.pages; page++) {
      for (const s of powerBarLayout(n, CATEGORIES.length, page).slots) {
        expect(inside(s.rect)).toBe(true);
        seen.add(s.index);
      }
    }
    expect(seen.size).toBe(n);
  });
});

describe('textos de botón', () => {
  it('usa el largo si cabe, si no el corto, y si no recorta', () => {
    expect(fitLabel(['Asteroide', 'Regalo'], 40)).toBe('Asteroide');
    expect(fitLabel(['Asteroide', 'Regalo'], 30)).toBe('Regalo');
    const cut = fitLabel(['Rayos gamma'], 20);
    expect(measureText(cut)).toBeLessThanOrEqual(20);
    expect('Rayos gamma'.startsWith(cut)).toBe(true);
  });
});

describe('fichas', () => {
  it('no bajan hasta la barra de poderes', () => {
    expect(SHEET.y + sheetMaxH()).toBeLessThanOrEqual(barTop() - 2);
    expect(SHEET.x + SHEET.w).toBeLessThanOrEqual(VIEW_W - MIN_BUTTON - 2);
  });

  it('la ficha de planeta más cargada cabe (recortando filas de elementos)', () => {
    const fit = planetSheetFit(6, 2, 5, sheetMaxH());
    expect(fit.h).toBeLessThanOrEqual(sheetMaxH());
    expect(fit.elements).toBeGreaterThanOrEqual(1);
    const roomy = planetSheetFit(5, 0, 2, 999);
    expect(roomy).toMatchObject({ elements: 2, mapRows: 10 });
    // Para que quepa una fila de elementos, el mini mapa encoge (sin desaparecer).
    expect(fit.mapRows).toBeGreaterThanOrEqual(4);
    // Sin sitio no se pasa del tope de filas (lo que sobra va en «+N»).
    expect(planetSheetFit(5, 0, 30, 999).elements).toBeLessThan(30);
  });
});

describe('selector de elementos', () => {
  it('todas las casillas de una página están dentro de la pantalla', () => {
    for (let i = 0; i < pickerPerPage(); i++) expect(inside(pickerTile(i)), String(i)).toBe(true);
  });

  it('con los 118 elementos hay páginas suficientes para llegar a todos', () => {
    expect(pickerPages(118) * pickerPerPage()).toBeGreaterThanOrEqual(118);
    expect(pickerPages(66)).toBe(Math.ceil(66 / pickerPerPage()));
    expect(pickerPages(0)).toBe(1);
  });
});
