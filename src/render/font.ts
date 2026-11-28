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
  // El signo menos tipográfico (lo usan «Población −25 %» y «Clima −2 °C») es el guion.
  '−': '.../.../###/.../...',
  '↑': '.#./###/.#./.#./.#.',
  '↓': '.#./.#./.#./###/.#.',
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

/** Un tramo horizontal de píxeles encendidos de un glifo: x, y y largo. */
export type GlyphRun = readonly [number, number, number];

const RUNS = new Map<string, readonly GlyphRun[]>();

/**
 * Píxeles de un glifo agrupados en tramos horizontales («###» es un solo rectángulo). Se calculan
 * una vez por carácter: dibujar texto es lo más repetido de toda la interfaz.
 */
export function glyphRuns(ch: string): readonly GlyphRun[] {
  let runs = RUNS.get(ch);
  if (runs) return runs;
  const rows = (GLYPHS[glyphKey(ch)] ?? '').split('/');
  const out: GlyphRun[] = [];
  rows.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      if (row[x] !== '#') {
        x++;
        continue;
      }
      const start = x;
      while (x < row.length && row[x] === '#') x++;
      out.push([start, y, x - start]);
    }
  });
  runs = out;
  RUNS.set(ch, runs);
  return runs;
}

/** Cuántos caracteres tiene un texto (los de fuera del plano básico cuentan como uno). */
function charCount(text: string): number {
  let n = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (c < 0xd800 || c > 0xdbff) n++;
  }
  return n;
}

/** Ancho en píxeles de un texto con la escala dada. */
export function measureText(text: string, scale = 1): number {
  const n = charCount(text);
  if (n === 0) return 0;
  return (n * (GLYPH_W + GLYPH_GAP) - GLYPH_GAP) * scale;
}

/** Cuántos caracteres caben como mucho en maxWidth píxeles. */
export function charsThatFit(maxWidth: number, scale = 1): number {
  return Math.max(0, Math.floor((maxWidth / scale + GLYPH_GAP) / (GLYPH_W + GLYPH_GAP)));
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
  if (w === 0) return;
  const cx = Math.round(align === 'center' ? x - w / 2 : align === 'right' ? x - w : x);
  const cy = Math.round(y);
  ctx.fillStyle = color;
  const image = cachedText(text, color, scale, w);
  if (image) ctx.drawImage(image, cx, cy);
  else paintText(ctx, text, cx, cy, scale);
}

type Paintable = Pick<CanvasRenderingContext2D, 'fillRect'>;

function paintText(ctx: Paintable, text: string, x: number, y: number, scale: number): void {
  let cx = x;
  for (const ch of text) {
    if (ch !== ' ') {
      for (const [px, py, len] of glyphRuns(ch)) {
        ctx.fillRect(cx + px * scale, y + py * scale, len * scale, scale);
      }
    }
    cx += (GLYPH_W + GLYPH_GAP) * scale;
  }
}

// Caché de textos ya pintados: cada texto que se repite (casi todos los de la interfaz) se pinta
// una vez en un lienzo pequeño y luego se copia de un golpe, en vez de un rectángulo por tramo.
// Un texto se guarda la segunda vez que aparece, para no llenar la caché con los que cambian en
// cada fotograma (el año, los contadores).
type TextImage = OffscreenCanvas | HTMLCanvasElement;
/** Textos guardados como mucho; al pasarse se empieza de cero. */
export const TEXT_CACHE_MAX = 1500;
const images = new Map<string, TextImage>();
const seenOnce = new Set<string>();

function newCanvas(w: number, h: number): TextImage | null {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  if (typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }
  return null;
}

function cachedText(text: string, color: string, scale: number, w: number): TextImage | null {
  const key = `${color}|${scale}|${text}`;
  const hit = images.get(key);
  if (hit) return hit;
  if (!seenOnce.has(key)) {
    if (seenOnce.size >= TEXT_CACHE_MAX) seenOnce.clear();
    seenOnce.add(key);
    return null;
  }
  const canvas = newCanvas(w, GLYPH_H * scale);
  const g = canvas?.getContext('2d') as Paintable & { fillStyle: string | CanvasGradient };
  if (!canvas || !g) return null;
  g.fillStyle = color;
  paintText(g, text, 0, 0, scale);
  if (images.size >= TEXT_CACHE_MAX) images.clear();
  images.set(key, canvas);
  return canvas;
}
