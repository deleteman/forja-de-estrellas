// La fuente 3 × 5 (render/font.ts) colocada en una imagen para hacer con ella una BitmapFont de Pixi:
// dónde va cada glifo, qué píxeles enciende y los datos de la fuente. Puro (no importa pixi.js).
import { GLYPHS, GLYPH_GAP, GLYPH_H, GLYPH_W, glyphKey, glyphPixels } from '../../font';

/** Nombre con el que se instala la fuente en Pixi. */
export const PIXEL_FONT = 'forja-3x5';
/** Glifos por fila del atlas. */
export const ATLAS_COLS = 16;
/** Separación entre glifos en el atlas, para que el muestreo no se coma el del vecino. */
export const ATLAS_PAD = 1;
/** Alto de línea de la fuente (5 px de glifo y 1 de aire, como en la interfaz). */
export const LINE_HEIGHT = GLYPH_H + 1;

export interface AtlasGlyph {
  key: string;
  x: number;
  y: number;
  pixels: Array<[number, number]>;
}

export interface GlyphAtlas {
  width: number;
  height: number;
  glyphs: AtlasGlyph[];
}

/** Coloca cada glifo de GLYPHS en una rejilla de ATLAS_COLS columnas. */
export function glyphAtlas(): GlyphAtlas {
  const keys = Object.keys(GLYPHS);
  const cellW = GLYPH_W + ATLAS_PAD;
  const cellH = GLYPH_H + ATLAS_PAD;
  const rows = Math.ceil(keys.length / ATLAS_COLS);
  const glyphs = keys.map((key, i) => ({
    key,
    x: (i % ATLAS_COLS) * cellW,
    y: Math.floor(i / ATLAS_COLS) * cellH,
    pixels: glyphPixels(key),
  }));
  return { width: ATLAS_COLS * cellW, height: rows * cellH, glyphs };
}

/** Lo mismo que BitmapFontData de Pixi, escrito aquí para no importar pixi.js. */
export interface PixelFontData {
  baseLineOffset: number;
  lineHeight: number;
  fontSize: number;
  fontFamily: string;
  pages: Array<{ id: number; file: string }>;
  chars: Record<
    string,
    {
      id: number;
      page: number;
      x: number;
      y: number;
      width: number;
      height: number;
      letter: string;
      xOffset: number;
      yOffset: number;
      xAdvance: number;
      kerning: Record<string, number>;
    }
  >;
}

/** Datos de la BitmapFont: un carácter por glifo más el espacio, todos con el mismo avance. */
export function pixelFontData(atlas: GlyphAtlas): PixelFontData {
  const advance = GLYPH_W + GLYPH_GAP;
  const chars: PixelFontData['chars'] = {};
  for (const g of atlas.glyphs) {
    chars[g.key] = {
      id: g.key.codePointAt(0)!,
      page: 0,
      x: g.x,
      y: g.y,
      width: GLYPH_W,
      height: GLYPH_H,
      letter: g.key,
      xOffset: 0,
      yOffset: 0,
      xAdvance: advance,
      kerning: {},
    };
  }
  // El espacio no tiene píxeles: se apunta a una esquina vacía del atlas.
  chars[' '] = {
    id: 32,
    page: 0,
    x: 0,
    y: 0,
    width: 0,
    height: 0,
    letter: ' ',
    xOffset: 0,
    yOffset: 0,
    xAdvance: advance,
    kerning: {},
  };
  return {
    baseLineOffset: 0,
    lineHeight: LINE_HEIGHT,
    fontSize: GLYPH_H,
    fontFamily: PIXEL_FONT,
    pages: [{ id: 0, file: '' }],
    chars,
  };
}

/** Un texto pasado a los glifos que existen (mayúsculas, sin tildes salvo la Ñ, «?» si falta). */
export function fontText(text: string): string {
  let out = '';
  for (const ch of text) out += ch === ' ' ? ' ' : glyphKey(ch);
  return out;
}
