// Menú principal: los botones caben y no se pisan en las pantallas posibles.
import { describe, expect, it } from 'vitest';
import { menuItems, newPageLayout, sizeButtons } from '../src/render/screens/mainMenu';
import { MIN_BUTTON, type Rect } from '../src/render/ui/widgets';

const inside = (r: Rect, w: number, h: number) =>
  r.x >= 0 && r.y >= 0 && r.x + r.w <= w && r.y + r.h <= h;
const overlaps = (a: Rect, b: Rect) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

describe('menú principal', () => {
  it.each([
    [384, 256],
    [640, 256],
    [384, 320],
  ])('seis opciones caben bajo el título en %i × %i', (w, h) => {
    const items = menuItems(6, w, h);
    for (const r of items) {
      expect(inside(r, w, h)).toBe(true);
      expect(r.h).toBeGreaterThanOrEqual(MIN_BUTTON);
      expect(r.y).toBeGreaterThanOrEqual(40);
    }
    for (let i = 1; i < items.length; i++) expect(overlaps(items[i - 1]!, items[i]!)).toBe(false);
  });

  it('los tamaños de mapa van en una fila dentro de la columna de Universo nuevo', () => {
    const col = newPageLayout(4, 384, 256).start;
    const sizes = sizeButtons(3, col.y, 384);
    expect(sizes[0]!.x).toBe(col.x);
    expect(sizes[2]!.x + sizes[2]!.w).toBeLessThanOrEqual(col.x + col.w);
    expect(overlaps(sizes[0]!, sizes[1]!)).toBe(false);
  });
});
