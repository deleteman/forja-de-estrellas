// Fuente pixel de 3×5. Cada glifo son 5 filas de 3 caracteres separadas por '/'
// ('#' = píxel encendido). Las minúsculas se dibujan como mayúsculas y las tildes
// se quitan (salvo la Ñ).

export const GLYPH_W = 3;
export const GLYPH_H = 5;
/** Separación entre letras, en píxeles de fuente. */
export const GLYPH_GAP = 1;

export const GLYPHS: Readonly<Record<string, string>> = {
  A: '.#./#.#/###/#.#/#.#',
  B: '##./#.#/##./#.#/##.',
  C: '.##/#../#../#../.##',
  D: '##./#.#/#.#/#.#/##.',
  E: '###/#../##./#../###',
  F: '###/#../##./#../#..',
  G: '.##/#../#.#/#.#/.##',
  H: '#.#/#.#/###/#.#/#.#',
  I: '###/.#./.#./.#./###',
  J: '..#/..#/..#/#.#/.#.',
  K: '#.#/#.#/##./#.#/#.#',
  L: '#../#../#../#../###',
  M: '#.#/###/###/#.#/#.#',
  N: '##./#.#/#.#/#.#/#.#',
  Ñ: '###/.../##./#.#/#.#',
  O: '.#./#.#/#.#/#.#/.#.',
  P: '##./#.#/##./#../#..',
  Q: '.#./#.#/#.#/##./.##',
  R: '##./#.#/##./#.#/#.#',
  S: '.##/#../.#./..#/##.',
  T: '###/.#./.#./.#./.#.',
  U: '#.#/#.#/#.#/#.#/###',
  V: '#.#/#.#/#.#/.#./.#.',
  W: '#.#/#.#/###/###/#.#',
  X: '#.#/#.#/.#./#.#/#.#',
  Y: '#.#/#.#/.#./.#./.#.',
  Z: '###/..#/.#./#../###',
  '0': '.#./#.#/#.#/#.#/.#.',
  '1': '.#./##./.#./.#./###',
  '2': '##./..#/.#./#../###',
  '3': '##./..#/.#./..#/##.',
  '4': '#.#/#.#/###/..#/..#',
  '5': '###/#../##./..#/##.',
  '6': '.##/#../##./#.#/.#.',
  '7': '###/..#/.#./.#./.#.',
  '8': '.#./#.#/.#./#.#/.#.',
  '9': '.#./#.#/.##/..#/##.',
  ' ': '.../.../.../.../...',
  '.': '.../.../.../.../.#.',
  ',': '.../.../.../.#./#..',
  ':': '.../.#./.../.#./...',
  '-': '.../.../###/.../...',
  '+': '.../.#./###/.#./...',
  '/': '..#/..#/.#./#../#..',
  '×': '.../#.#/.#./#.#/...',
  '%': '#.#/..#/.#./#../#.#',
  '?': '##./..#/.#./.../.#.',
  '!': '.#./.#./.#./.../.#.',
  '(': '.#./#../#../#../.#.',
  ')': '.#./..#/..#/..#/.#.',
  '¿': '.#./.../.#./#../.##',
  '¡': '.#./.../.#./.#./.#.',
  '"': '#.#/#.#/.../.../...',
  "'": '.#./.#./.../.../...',
  '<': '..#/.#./#../.#./..#',
  '>': '#../.#./..#/.#./#..',
  '«': '.../.#./#../.#./...',
  '»': '.../.#./..#/.#./...',
  '=': '.../###/.../###/...',
  _: '.../.../.../.../###',
  '|': '.#./.#./.#./.#./.#.',
  '*': '.../#.#/.#./#.#/...',
  '·': '.../.../.#./.../...',
  '°': '###/#.#/###/.../...',
};

/** Normaliza un carácter al glifo disponible ('?' si no existe). */
export function glyphKey(ch: string): string {
  if (ch === 'ñ' || ch === 'Ñ') return 'Ñ';
  const up = ch.toUpperCase();
  if (GLYPHS[up]) return up;
  const plain = up.normalize('NFD').replace(/[̀-ͯ]/g, '');
  return GLYPHS[plain] ? plain : '?';
}

/** Píxeles encendidos de un glifo como pares [x, y]. */
export function glyphPixels(ch: string): Array<[number, number]> {
  const rows = (GLYPHS[glyphKey(ch)] ?? '').split('/');
  const out: Array<[number, number]> = [];
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) if (row[x] === '#') out.push([x, y]);
  });
  return out;
}

/** Ancho en píxeles de un texto con la escala dada. */
export function measureText(text: string, scale = 1): number {
  const n = [...text].length;
  if (n === 0) return 0;
  return (n * (GLYPH_W + GLYPH_GAP) - GLYPH_GAP) * scale;
}

/** Parte un texto en líneas que no pasen de maxWidth píxeles (corta por palabras). */
export function wrapText(text: string, maxWidth: number, scale = 1): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const candidate = line ? `${line} ${word}` : word;
    if (measureText(candidate, scale) <= maxWidth || !line) {
      line = candidate;
    } else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  return lines;
}

export type TextAlign = 'left' | 'center' | 'right';

/** Dibuja texto pixelado. (x, y) es el borde superior; x depende de la alineación. */
export function drawText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  color: string,
  scale = 1,
  align: TextAlign = 'left',
): void {
  const w = measureText(text, scale);
  let cx = Math.round(align === 'center' ? x - w / 2 : align === 'right' ? x - w : x);
  const cy = Math.round(y);
  ctx.fillStyle = color;
  for (const ch of text) {
    for (const [px, py] of glyphPixels(ch)) {
      ctx.fillRect(cx + px * scale, cy + py * scale, scale, scale);
    }
    cx += (GLYPH_W + GLYPH_GAP) * scale;
  }
}
