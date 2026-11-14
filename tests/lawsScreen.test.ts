// Pantalla de leyes: todo cabe en pantalla y la barra traduce bien el toque en valor.
import { describe, expect, it } from 'vitest';
import { rules } from '../src/rules/config';
import { SLIDERS, SWITCHES, copyLaws, withLaws, type Laws } from '../src/rules/laws';
import { fillTemplate, lawEffect, lawText } from '../src/render/ui/lawText';
import {
  infoLines,
  lawValueText,
  lawsLayout,
  sliderFraction,
  sliderValueAt,
} from '../src/render/screens/lawsScreen';
import { MIN_BUTTON, type Rect } from '../src/render/ui/widgets';

const inside = (r: Rect, w: number, h: number) =>
  r.x >= 0 && r.y >= 0 && r.x + r.w <= w && r.y + r.h <= h;

const overlaps = (a: Rect, b: Rect) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

describe('pantalla de leyes', () => {
  it.each([
    [384, 256],
    [640, 256],
    [384, 300],
  ])('todo cabe sin pisarse en %i × %i', (w, h) => {
    const l = lawsLayout(w, h);
    const rects = [...l.sliders.map((s) => s.bar), ...l.switches, l.info, l.reset, l.close];
    expect(l.sliders).toHaveLength(SLIDERS.length);
    expect(l.switches).toHaveLength(SWITCHES.length);
    for (const r of rects) expect(inside(r, w, h)).toBe(true);
    for (let i = 0; i < rects.length; i++) {
      for (let j = i + 1; j < rects.length; j++) expect(overlaps(rects[i]!, rects[j]!)).toBe(false);
    }
    for (const r of l.switches) expect(r.h).toBeGreaterThanOrEqual(MIN_BUTTON);
  });

  it('los extremos de la barra dan los extremos del rango', () => {
    const bar = { x: 10, y: 0, w: 100, h: 30 };
    const lim = rules.lawLimits.gravity!;
    expect(sliderValueAt('gravity', bar, 0, rules)).toBe(lim.min);
    expect(sliderValueAt('gravity', bar, 200, rules)).toBe(lim.max);
    expect(sliderFraction('gravity', lim.max, rules)).toBe(1);
    expect(sliderValueAt('fusion', bar, 60, rules)).toBe(1);
  });

  it('el valor se lee con coma decimal', () => {
    expect(lawValueText('gravity', 1.5)).toBe('×1,5');
    expect(lawValueText('initialMetallicity', 0.3)).toBe('0,3');
  });
});

const withPatch = (patch: Partial<Laws>) => withLaws(rules, { ...copyLaws(rules.laws), ...patch });
const ALL_IDS = [...SLIDERS, ...SWITCHES].map((d) => d.id as string).concat('mapSize');

describe('explicación de las leyes', () => {
  it('en la pantalla más pequeña caben al menos ocho líneas de explicación', () => {
    const l = lawsLayout(384, 256);
    expect(Math.floor((l.info.h - 4) / 8)).toBeGreaterThanOrEqual(8);
  });

  it('cada ley tiene nombre y explicación en data/laws.json', () => {
    for (const id of ALL_IDS) {
      expect(lawText(id).label).not.toBe(id);
      expect(lawText(id).what.length).toBeGreaterThan(10);
    }
  });

  it('ningún efecto deja huecos sin rellenar, con las leyes normales ni en los extremos', () => {
    for (const r of [
      rules,
      withPatch({ gravity: 2, fusion: 2, initialMetallicity: 1, chaos: true }),
    ]) {
      for (const id of ALL_IDS) expect(lawEffect(id, r)).not.toMatch(/[{}]/);
    }
  });

  it('el efecto enseña los números de las reglas', () => {
    expect(lawEffect('gravity', withPatch({ gravity: 2 }))).toContain('0,04');
    expect(lawEffect('gravity', rules)).toContain('0,08');
    expect(lawEffect('fusion', withPatch({ fusion: 2 }))).toContain('×2');
    expect(lawEffect('mapSize', withPatch({ mapSize: 1 }))).toContain('128 × 96');
  });

  it('a cero, el texto de «a cero»', () => {
    expect(lawEffect('fusion', withPatch({ fusion: 0 }))).toBe(lawText('fusion').zero);
    expect(lawEffect('lifeEase', withPatch({ lifeEase: 0 }))).toBe(lawText('lifeEase').zero);
  });

  it('la metalicidad dice si ya da planetas', () => {
    expect(lawEffect('initialMetallicity', withPatch({ initialMetallicity: 1 }))).toContain(
      lawText('initialMetallicity').planetsYes!,
    );
    expect(lawEffect('initialMetallicity', withPatch({ initialMetallicity: 0.3 }))).toContain(
      lawText('initialMetallicity').planetsNo!,
    );
  });

  it('un interruptor explica lo que pasa encendido y apagado', () => {
    expect(lawEffect('chaos', withPatch({ chaos: true }))).toContain('100 M años');
    expect(lawEffect('chaos', rules)).toBe(lawText('chaos').off);
  });

  it('el panel compara con lo normal solo si la ley está cambiada', () => {
    const normal = rules;
    const same = infoLines('gravity', rules, normal, 170)
      .map((l) => l.text)
      .join(' ');
    expect(same).toContain('Ahora');
    expect(same).not.toContain('Normal:');
    const changed = infoLines('gravity', withPatch({ gravity: 2 }), normal, 170)
      .map((l) => l.text)
      .join(' ');
    expect(changed).toContain('Normal:');
  });

  it('sin ley elegida invita a tocar una', () => {
    expect(infoLines(null, rules, rules, 170)[0]!.text).toMatch(/Toca/);
  });

  it('rellena las plantillas y deja los huecos desconocidos', () => {
    expect(fillTemplate('{a} y {b}', { a: '1' })).toBe('1 y {b}');
  });
});

describe('textos de las leyes en la fuente pixel', () => {
  it('todos los caracteres tienen glifo (nada sale como «?»)', async () => {
    const { glyphKey } = await import('../src/render/font');
    const texts: string[] = [];
    for (const id of ALL_IDS) {
      const t = lawText(id);
      texts.push(t.label, t.short ?? '', t.what, t.zero ?? '');
      texts.push(
        lawEffect(id, rules),
        lawEffect(id, withPatch({ gravity: 2, initialMetallicity: 1, chaos: true })),
      );
    }
    const bad = new Set<string>();
    for (const text of texts) {
      for (const ch of text) if (ch !== ' ' && ch !== '?' && glyphKey(ch) === '?') bad.add(ch);
    }
    expect([...bad]).toEqual([]);
  });
});
