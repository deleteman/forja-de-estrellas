import { describe, expect, it, vi } from 'vitest';
import { RateMeter } from '../src/render/fps';
import {
  GLYPHS,
  GLYPH_H,
  GLYPH_W,
  charsThatFit,
  drawText,
  glyphKey,
  glyphPixels,
  glyphRuns,
  measureText,
} from '../src/render/font';
import { fitLabel } from '../src/render/ui/widgets';
import { fitToViewport } from '../src/render/screen';

describe('RateMeter', () => {
  it('mide 60 por segundo con fotogramas de 16,67 ms', () => {
    const m = new RateMeter(500);
    for (let i = 0; i < 60; i++) m.tick(1000 / 60);
    expect(m.rate).toBeCloseTo(60, 0);
  });

  it('cuenta varias ocurrencias por tick', () => {
    const m = new RateMeter(1000);
    for (let i = 0; i < 10; i++) m.tick(100, 6);
    expect(m.rate).toBeCloseTo(60, 5);
  });
});

describe('fuente pixel', () => {
  it('todos los glifos tienen 5 filas de 3 píxeles', () => {
    for (const [ch, glyph] of Object.entries(GLYPHS)) {
      const rows = glyph.split('/');
      expect(rows, ch).toHaveLength(GLYPH_H);
      for (const row of rows) expect(row, ch).toMatch(new RegExp(`^[.#]{${GLYPH_W}}$`));
    }
  });

  it('normaliza minúsculas, tildes y caracteres desconocidos', () => {
    expect(glyphKey('a')).toBe('A');
    expect(glyphKey('ó')).toBe('O');
    expect(glyphKey('ñ')).toBe('Ñ');
    expect(glyphKey('@')).toBe('?');
  });

  it('el espacio no enciende píxeles y la I sí', () => {
    expect(glyphPixels(' ')).toHaveLength(0);
    expect(glyphPixels('I').length).toBeGreaterThan(0);
  });

  it('los tramos de cada glifo encienden exactamente sus píxeles, y se calculan una vez', () => {
    for (const ch of Object.keys(GLYPHS)) {
      const fromRuns = glyphRuns(ch)
        .flatMap(([x, y, len]) => Array.from({ length: len }, (_, i) => `${x + i},${y}`))
        .sort();
      const pixels = glyphPixels(ch)
        .map(([x, y]) => `${x},${y}`)
        .sort();
      expect(fromRuns, ch).toEqual(pixels);
    }
    expect(glyphRuns('E')).toBe(glyphRuns('E'));
    // «###» arriba de la E es un solo tramo.
    expect(glyphRuns('E')[0]).toEqual([0, 0, 3]);
  });

  it('drawText pinta un rectángulo por tramo y nada por los espacios', () => {
    const rects: number[][] = [];
    const ctx = {
      fillStyle: '',
      fillRect: (...r: number[]) => rects.push(r),
    } as unknown as CanvasRenderingContext2D;
    drawText(ctx, 'E E', 0, 0, '#fff');
    expect(rects).toHaveLength(glyphRuns('E').length * 2);
    expect(rects[0]).toEqual([0, 0, 3, 1]);
    expect(rects.at(-1)![0]).toBeGreaterThanOrEqual(8);
  });

  it('un texto que se repite se pinta una vez y luego se copia como imagen', () => {
    const painted: number[][] = [];
    class FakeOffscreen {
      constructor(
        public width: number,
        public height: number,
      ) {}
      getContext() {
        return { fillStyle: '', fillRect: (...r: number[]) => painted.push(r) };
      }
    }
    vi.stubGlobal('OffscreenCanvas', FakeOffscreen);
    try {
      const rects: number[][] = [];
      const images: Array<{ img: FakeOffscreen; x: number; y: number }> = [];
      const ctx = {
        fillStyle: '',
        fillRect: (...r: number[]) => rects.push(r),
        drawImage: (img: FakeOffscreen, x: number, y: number) => images.push({ img, x, y }),
      } as unknown as CanvasRenderingContext2D;
      // Primera vez: rectángulos, sin caché.
      drawText(ctx, 'CACHE 1', 10, 20, '#abc');
      expect(rects.length).toBeGreaterThan(0);
      expect(images).toHaveLength(0);
      // Segunda: se pinta en su lienzo y se copia; tercera: solo se copia.
      rects.length = 0;
      drawText(ctx, 'CACHE 1', 10, 20, '#abc');
      drawText(ctx, 'CACHE 1', 30, 40, '#abc', 1, 'right');
      expect(rects).toHaveLength(0);
      expect(images).toHaveLength(2);
      expect(images[0]!.img).toBe(images[1]!.img);
      expect(images[0]!.img.width).toBe(measureText('CACHE 1'));
      expect(images[0]!.img.height).toBe(GLYPH_H);
      expect(images[1]!.x).toBe(30 - measureText('CACHE 1'));
      const once = painted.length;
      expect(once).toBeGreaterThan(0);
      drawText(ctx, 'CACHE 1', 0, 0, '#abc');
      expect(painted).toHaveLength(once);
      // Otro color es otra imagen.
      drawText(ctx, 'CACHE 1', 0, 0, '#fff');
      drawText(ctx, 'CACHE 1', 0, 0, '#fff');
      expect(images.at(-1)!.img).not.toBe(images[0]!.img);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('charsThatFit es lo contrario de measureText', () => {
    for (let n = 0; n < 50; n++) {
      const w = measureText('A'.repeat(n));
      expect(charsThatFit(w)).toBe(n);
      if (n > 0) expect(charsThatFit(w - 1)).toBe(n - 1);
    }
    expect(charsThatFit(14, 2)).toBe(2);
  });

  it('fitLabel recorta de una vez a lo que cabe', () => {
    expect(fitLabel(['hola mundo'], measureText('hola'))).toBe('hola');
    expect(fitLabel(['larguisimo', 'corto'], measureText('corto'))).toBe('corto');
    expect(fitLabel(['abc'], 0)).toBe('');
  });

  it('mide el ancho con separación entre letras', () => {
    expect(measureText('')).toBe(0);
    expect(measureText('A')).toBe(3);
    expect(measureText('AB')).toBe(7);
    expect(measureText('AB', 2)).toBe(14);
  });
});

describe('fitToViewport', () => {
  it('llena el ancho en un móvil horizontal alargado y centra en vertical', () => {
    const fit = fitToViewport(1152, 1000);
    expect(fit.width).toBe(1152);
    expect(fit.height).toBe(768);
    expect(fit.top).toBe(116);
  });

  it('llena el alto si la pantalla es más ancha que 3:2', () => {
    const fit = fitToViewport(844, 390);
    expect(fit.height).toBe(390);
    expect(fit.width).toBe(585);
    expect(fit.left).toBe(129);
  });

  it('mantiene la proporción 3:2', () => {
    const fit = fitToViewport(2000, 3000);
    expect(fit.width / fit.height).toBeCloseTo(1.5, 2);
  });
});
