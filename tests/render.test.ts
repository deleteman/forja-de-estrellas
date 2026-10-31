import { describe, expect, it } from 'vitest';
import { RateMeter } from '../src/render/fps';
import { GLYPHS, GLYPH_H, GLYPH_W, glyphKey, glyphPixels, measureText } from '../src/render/font';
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
