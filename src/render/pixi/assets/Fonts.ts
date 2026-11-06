// La fuente 3 × 5 como BitmapFont de Pixi: el atlas (glyphAtlas.ts) se pinta en blanco en un lienzo,
// se sube como textura sin suavizado y cada texto se tiñe con un rol de la paleta.
import { BitmapFont, BitmapText, Cache, Texture } from 'pixi.js';
import { GLYPH_H } from '../../font';
import { PIXEL_FONT, fontText, glyphAtlas, pixelFontData } from './glyphAtlas';
import { NO_TINT, PALETTE } from './Palette';

let installed = false;

/** Instala la fuente una vez (hace falta un documento: solo en el navegador). */
export function installPixelFont(): void {
  if (installed) return;
  const atlas = glyphAtlas();
  const canvas = document.createElement('canvas');
  canvas.width = atlas.width;
  canvas.height = atlas.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('No se pudo crear el atlas de la fuente');
  // El blanco puro no es un color de la paleta: es la máscara que luego se tiñe.
  ctx.fillStyle = 'white';
  for (const g of atlas.glyphs) {
    for (const [x, y] of g.pixels) ctx.fillRect(g.x + x, g.y + y, 1, 1);
  }
  const texture = Texture.from(canvas);
  texture.source.scaleMode = 'nearest';
  const font = new BitmapFont({ data: pixelFontData(atlas), textures: [texture] });
  font.applyFillAsTint = true;
  Cache.set(`${PIXEL_FONT}-bitmap`, font);
  installed = true;
}

/**
 * Un texto con la fuente pixel, del color de un rol de la paleta (sin rol, blanco, para teñirlo
 * luego con `tint`). (x, y) es su esquina.
 */
export function pixelText(text: string, role?: string): BitmapText {
  installPixelFont();
  const t = new BitmapText({
    text: fontText(text),
    style: {
      fontFamily: PIXEL_FONT,
      fontSize: GLYPH_H,
      fill: role ? PALETTE.color(role) : NO_TINT,
    },
  });
  t.roundPixels = true;
  return t;
}

/** Cambia el texto de un BitmapText de la fuente pixel. */
export function setPixelText(t: BitmapText, text: string): void {
  const next = fontText(text);
  if (t.text !== next) t.text = next;
}
