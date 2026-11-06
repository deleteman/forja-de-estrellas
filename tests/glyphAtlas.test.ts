// La fuente 3 × 5 en un atlas para la BitmapFont de Pixi: cada glifo en su sitio, sin pisarse, y los
// textos pasados a los glifos que existen igual que en el Canvas 2D.
import { describe, expect, it } from 'vitest';
import { GLYPHS, GLYPH_GAP, GLYPH_H, GLYPH_W, measureText } from '../src/render/font';
import {
  ATLAS_PAD,
  PIXEL_FONT,
  fontText,
  glyphAtlas,
  pixelFontData,
} from '../src/render/pixi/assets/glyphAtlas';

describe('glyphAtlas', () => {
  const atlas = glyphAtlas();

  it('tiene todos los glifos de la fuente', () => {
    expect(atlas.glyphs.map((g) => g.key).sort()).toEqual(Object.keys(GLYPHS).sort());
  });

  it('cada glifo cabe en el atlas y no pisa a otro (con su separación)', () => {
    const used = new Set<string>();
    for (const g of atlas.glyphs) {
      expect(g.x + GLYPH_W + ATLAS_PAD).toBeLessThanOrEqual(atlas.width);
      expect(g.y + GLYPH_H + ATLAS_PAD).toBeLessThanOrEqual(atlas.height);
      for (const [x, y] of g.pixels) {
        const key = `${g.x + x},${g.y + y}`;
        expect(used.has(key), key).toBe(false);
        used.add(key);
      }
    }
  });

  it('copia los píxeles de cada glifo', () => {
    const a = atlas.glyphs.find((g) => g.key === 'A')!;
    // A: .#. / #.# / ### / #.# / #.#
    expect(a.pixels).toContainEqual([1, 0]);
    expect(a.pixels).toContainEqual([0, 2]);
    expect(a.pixels).not.toContainEqual([0, 0]);
  });
});

describe('pixelFontData', () => {
  const data = pixelFontData(glyphAtlas());

  it('cada glifo y el espacio avanzan 4 px, como en el Canvas 2D', () => {
    expect(data.fontFamily).toBe(PIXEL_FONT);
    expect(data.fontSize).toBe(GLYPH_H);
    expect(data.chars[' ']?.xAdvance).toBe(GLYPH_W + GLYPH_GAP);
    for (const c of Object.values(data.chars)) expect(c.xAdvance).toBe(GLYPH_W + GLYPH_GAP);
  });

  it('el ancho de un texto sale igual que con measureText', () => {
    const text = 'AÑO 4.100';
    const chars = [...fontText(text)];
    const width = chars.length * (GLYPH_W + GLYPH_GAP) - GLYPH_GAP;
    expect(width).toBe(measureText(text));
  });
});

describe('fontText', () => {
  it('pasa a mayúsculas, quita tildes salvo la Ñ y pone «?» a lo que no existe', () => {
    expect(fontText('año')).toBe('AÑO');
    expect(fontText('Éxodo')).toBe('EXODO');
    expect(fontText('a b')).toBe('A B');
    expect(fontText('☃')).toBe('?');
  });
});
