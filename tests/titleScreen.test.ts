// Pantalla de título (maqueta B «La forja»): la estrella a la izquierda sin pisar los botones, el
// título sin pisar la versión, la estrella más clara en el centro que en el borde, el fondo que se
// mueve poco y menos cuanto más lejos, y los fogonazos de vez en cuando.
import { describe, expect, it } from 'vitest';
import { FLARE_SECONDS, FlareFx } from '../src/render/flareLayer';
import { measureText } from '../src/render/font';
import { changelogButton } from '../src/render/screens/changelogPage';
import { menuItems } from '../src/render/screens/mainMenu';
import {
  DRIFT_PX_PER_S,
  FLARE_EVERY,
  NEBULA_DEPTH,
  STAR_TONES,
  SWAY_PX,
  TITLE_LINES,
  TITLE_SCALE,
  nebulaPixels,
  nextFlareDelay,
  starLayers,
  starTone,
  titleLayout,
  titleStarPixels,
  titleSway,
} from '../src/render/screens/titleArt';
import type { PixelCtx } from '../src/render/painter';

const SCREENS = [
  [384, 256],
  [640, 256],
  [384, 320],
] as const;

const layoutFor = (w: number, h: number) =>
  titleLayout(w, h, changelogButton(w, '0.3.13'), (t) => measureText(t, TITLE_SCALE));

describe('pantalla de título', () => {
  it.each(SCREENS)('la estrella y su fogonazo caben a la izquierda de los botones en %i × %i', (w, h) => {
    const l = layoutFor(w, h);
    const { x, y, r } = l.star;
    expect(r).toBeGreaterThanOrEqual(50);
    const reach = r + 6 * (r / 20) + 3; // lo más alto de la protuberancia
    expect(x - reach).toBeGreaterThanOrEqual(0);
    expect(y - reach).toBeGreaterThanOrEqual(0);
    expect(y + reach).toBeLessThanOrEqual(h);
    for (const b of menuItems(6, w, h)) expect(x + reach).toBeLessThanOrEqual(b.x);
  });

  it.each(SCREENS)('el título va encima de los botones y dentro de su columna en %i × %i', (w, h) => {
    const l = layoutFor(w, h);
    const first = menuItems(6, w, h)[0]!;
    expect(l.title.ys.at(-1)! + 5 * TITLE_SCALE).toBeLessThan(first.y);
    for (const text of TITLE_LINES) {
      const half = measureText(text, TITLE_SCALE) / 2;
      expect(l.title.cx - half).toBeGreaterThanOrEqual(l.column.x);
      expect(l.title.cx + half).toBeLessThanOrEqual(l.column.x + l.column.w);
    }
  });

  it('la estrella es más clara en el centro que en el borde, con el mismo ruido', () => {
    for (const n of [0, 0.5, 1]) expect(starTone(0, n)).toBeGreaterThan(starTone(0.95, n));
    expect(starTone(0, 0.5)).toBeGreaterThanOrEqual(STAR_TONES.length - 2);
  });

  it('la estrella es un disco opaco y su granulación hierve con el tiempo', () => {
    const r = 20;
    const a = titleStarPixels(r, 0);
    const b = titleStarPixels(r, 3);
    const alpha = (px: Uint8ClampedArray, x: number, y: number) => px[(y * 2 * r + x) * 4 + 3];
    expect(alpha(a, r, r)).toBe(255);
    expect(alpha(a, 0, 0)).toBe(0);
    let changed = 0;
    for (let i = 0; i < a.length; i += 4) if (a[i] !== b[i]) changed++;
    expect(changed).toBeGreaterThan(20);
  });

  it('la nebulosa brilla más junto a la estrella que en la esquina contraria', () => {
    const w = 120;
    const h = 80;
    const px = nebulaPixels(w, h, 30, 40, 20);
    const red = (x: number, y: number) => px[(y * w + x) * 4]!;
    expect(red(30, 40)).toBeGreaterThan(red(w - 1, 0));
  });

  it('el fondo se mueve poco, y las capas lejanas menos que las cercanas (parallax)', () => {
    for (let t = 0; t < 120; t += 0.7) {
      const s = titleSway(t);
      expect(Math.abs(s.x)).toBeLessThanOrEqual(SWAY_PX.x);
      expect(Math.abs(s.y)).toBeLessThanOrEqual(SWAY_PX.y);
    }
    expect(DRIFT_PX_PER_S).toBeLessThanOrEqual(2);
    const depths = starLayers().map((l) => l.depth);
    expect(depths).toEqual([...depths].sort((a, b) => a - b));
    expect(NEBULA_DEPTH).toBeLessThan(depths[0]!);
  });

  it('los fogonazos llegan de vez en cuando, entre el mínimo y el máximo', () => {
    expect(nextFlareDelay(() => 0)).toBe(FLARE_EVERY.min);
    expect(nextFlareDelay(() => 0.999)).toBeLessThanOrEqual(FLARE_EVERY.max);
    expect(FLARE_EVERY.min).toBeGreaterThanOrEqual(FLARE_SECONDS * 0.5);
  });
});

describe('fogonazo de una estrella grande', () => {
  function heights(scale: number): number {
    const fx = new FlareFx();
    fx.onEvent({ type: 'flare', year: 0, id: 1, radiusAU: 0 }, 0);
    let top = 0;
    const ctx: PixelCtx = {
      fillStyle: '',
      globalAlpha: 1,
      fillRect: (x, y) => {
        if (ctx.fillStyle === '#ffd65a' || ctx.fillStyle === '#ff8a3a') {
          top = Math.max(top, Math.hypot(x - 100, y - 100));
        }
      },
    };
    fx.draw(ctx, 1, 100, 100, 50, 50, FLARE_SECONDS * 0.4, scale);
    return top;
  }

  it('con escala, la protuberancia sube más que la de la vista de sistema', () => {
    expect(heights(3)).toBeGreaterThan(heights(1) + 10);
  });
});
