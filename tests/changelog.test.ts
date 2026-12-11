// Cambios de cada versión en el menú principal: la versión que se juega tiene su entrada, el
// botón de la esquina no pisa nada y la lista se puede recorrer entera.
import { describe, expect, it } from 'vitest';
import pkg from '../package.json';
import {
  CHANGELOG_ENTRIES,
  changelogButton,
  changelogLayout,
  changelogLines,
  clampScroll,
  linesHeight,
} from '../src/render/screens/changelogPage';
import { menuItems } from '../src/render/screens/mainMenu';
import { TITLE_LINES, TITLE_SCALE, titleLayout } from '../src/render/screens/titleArt';
import { glyphKey, measureText } from '../src/render/font';
import { MIN_BUTTON, type Rect } from '../src/render/ui/widgets';

const overlaps = (a: Rect, b: Rect) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

const SCREENS = [
  [384, 256],
  [640, 256],
  [384, 320],
] as const;

describe('cambios de cada versión', () => {
  it('la versión de package.json tiene su entrada, y es la primera', () => {
    expect(CHANGELOG_ENTRIES[0]!.version).toBe(pkg.version);
  });

  it('cada versión sale una vez, con fecha y al menos un cambio', () => {
    const seen = new Set<string>();
    for (const e of CHANGELOG_ENTRIES) {
      expect(seen.has(e.version)).toBe(false);
      seen.add(e.version);
      expect(e.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(e.changes.length).toBeGreaterThan(0);
    }
  });

  it('todos los caracteres tienen glifo en la fuente', () => {
    for (const e of CHANGELOG_ENTRIES) {
      for (const ch of e.changes.join('')) {
        if (ch !== ' ' && ch !== '?') expect(glyphKey(ch), `«${ch}»`).not.toBe('?');
      }
    }
  });

  it.each(SCREENS)('el botón de la esquina no pisa el título ni el menú en %i × %i', (w, h) => {
    const corner = changelogButton(w, '0.3.10');
    expect(corner.x + corner.w).toBeLessThanOrEqual(w);
    expect(corner.h).toBeGreaterThanOrEqual(MIN_BUTTON);
    // En Universo nuevo y en Cambios el título va centrado en una línea.
    const titleW = measureText('Forja de Estrellas', 2);
    expect(corner.x).toBeGreaterThanOrEqual(w / 2 + titleW / 2);
    // En la pantalla de título, el título en dos líneas no llega a la esquina.
    const l = titleLayout(w, h, corner, (t) => measureText(t, TITLE_SCALE));
    for (const text of TITLE_LINES) {
      expect(l.title.cx + measureText(text, TITLE_SCALE) / 2).toBeLessThanOrEqual(corner.x);
    }
    for (const r of menuItems(6, w, h)) expect(overlaps(corner, r)).toBe(false);
  });

  it('ninguna línea se sale de su ancho, la versión que se juega va marcada', () => {
    const maxW = changelogLayout(384, 256).list.w;
    const lines = changelogLines(CHANGELOG_ENTRIES, maxW, pkg.version);
    for (const l of lines) expect(l.indent + measureText(l.text)).toBeLessThanOrEqual(maxW);
    expect(lines.filter((l) => l.kind === 'current')).toHaveLength(1);
    expect(lines[0]!.kind).toBe('current');
  });

  it('el desplazamiento llega al final y no pasa de él', () => {
    const { list } = changelogLayout(384, 256);
    const h = linesHeight(changelogLines(CHANGELOG_ENTRIES, list.w));
    expect(clampScroll(-50, h, list.h)).toBe(0);
    expect(clampScroll(Infinity, h, list.h)).toBe(Math.max(0, h - list.h));
    expect(clampScroll(10, 50, list.h)).toBe(0);
  });

  it.each(SCREENS)('lista, Atrás y flechas caben y no se pisan en %i × %i', (w, h) => {
    const { list, back, up, down } = changelogLayout(w, h);
    for (const r of [list, back, up, down]) {
      expect(r.x).toBeGreaterThanOrEqual(0);
      expect(r.x + r.w).toBeLessThanOrEqual(w);
      expect(r.y + r.h).toBeLessThanOrEqual(h);
    }
    expect(overlaps(back, up)).toBe(false);
    expect(overlaps(up, down)).toBe(false);
    expect(list.y + list.h).toBeLessThanOrEqual(back.y);
  });
});
