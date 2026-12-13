// Las hojas del suelo a 48 px (art/terreno/) reducidas para los horneados de lejos (16, 8 y 4 px por
// casilla): un solo dibujo a varios tamaños (docs/fases/fase-11-suelo48.md §3). Cada bloque de
// f × f texeles pasa a ser uno, encendido si lo está al menos una parte (`share`) del bloque; así no
// se pierden las líneas finas, como pasa al dejar que la GPU coja un texel de cada f. Las máscaras
// (de una tinta) salen en blanco; lo que va a color (objetos) nunca mezcla colores: el borde de la
// silueta reducida lleva el contorno y lo de dentro el color que más se repite en su bloque sin
// contar el contorno (si no, el trigo, con más contorno que relleno, quedaba negro). Puro.
import type { Rgba } from './detailSheets';

/**
 * Parte del bloque que tiene que estar encendida, por tipo de hoja. Lo que entra por un borde, la
 * mitad: la costa no engorda ni adelgaza. Las olas, la mitad: de lejos solo quedan las crestas
 * gruesas (con menos, el mar se llenaba de puntos). Objetos, algo menos de la mitad. Lo fino (el
 * dibujo de los biomas, la orilla y la espuma): `lineShare`.
 */
export const DETAIL_SHARE = {
  edges: 0.5,
  water: 0.5,
  objects: 0.4,
} as const;

/** Lo que ocupa en un bloque de `factor` una línea de un texel que lo cruza: así no se pierde. */
export function lineShare(factor: number): number {
  return 1 / factor;
}

/** Un texel cuenta como encendido con esta opacidad o más. */
const OPAQUE = 128;

/** Cuántos texeles de un bloque de `area` hacen falta para encenderlo. */
export function needOn(area: number, share: number): number {
  return Math.max(1, Math.ceil(area * share - 1e-9));
}

/** El factor de reducción de una casilla de `tile` texeles a `px` (un divisor de `tile`). */
export function reduceFactor(tile: number, px: number): number {
  let f = Math.max(1, Math.floor(tile / Math.max(1, px)));
  while (f > 1 && tile % f !== 0) f--;
  return f;
}

/** Recorre los bloques de `factor` de una imagen (el último puede quedar cortado). */
function reduce(
  img: Rgba,
  factor: number,
  share: number,
  pick: (out: Uint8ClampedArray, o: number, on: number[]) => void,
): Rgba {
  const width = Math.ceil(img.width / factor);
  const height = Math.ceil(img.height / factor);
  const rgba = new Uint8ClampedArray(width * height * 4);
  const on: number[] = [];
  for (let by = 0; by < height; by++) {
    for (let bx = 0; bx < width; bx++) {
      on.length = 0;
      const x1 = Math.min(img.width, (bx + 1) * factor);
      const y1 = Math.min(img.height, (by + 1) * factor);
      for (let y = by * factor; y < y1; y++) {
        for (let x = bx * factor; x < x1; x++) {
          const i = (y * img.width + x) * 4;
          if (img.rgba[i + 3]! >= OPAQUE) on.push(i);
        }
      }
      const area = (x1 - bx * factor) * (y1 - by * factor);
      if (on.length < needOn(area, share)) continue;
      pick(rgba, (by * width + bx) * 4, on);
    }
  }
  return { rgba, width, height };
}

/** Una máscara de una tinta reducida: blanco donde el bloque está encendido. */
export function reduceMask(img: Rgba, factor: number, share: number): Rgba {
  if (factor <= 1) return img;
  return reduce(img, factor, share, (out, o) => out.fill(255, o, o + 4));
}

/** El color (0xrrggbb) del texel que empieza en `i`. */
const colorAt = (img: Rgba, i: number) =>
  (img.rgba[i]! << 16) | (img.rgba[i + 1]! << 8) | img.rgba[i + 2]!;

/** El color opaco más oscuro de un dibujo: su contorno (-1 si no tiene nada). */
export function outlineOf(img: Rgba): number {
  let best = -1;
  let dark = Infinity;
  for (let i = 0; i < img.rgba.length; i += 4) {
    if (img.rgba[i + 3]! < OPAQUE) continue;
    const l = 0.3 * img.rgba[i]! + 0.59 * img.rgba[i + 1]! + 0.11 * img.rgba[i + 2]!;
    if (l < dark) {
      dark = l;
      best = colorAt(img, i);
    }
  }
  return best;
}

/**
 * Un dibujo a color reducido. Cada bloque encendido lleva el color que más se repite en él sin
 * contar el contorno (el más oscuro, `outlineOf`); el contorno solo si no hay otro o si el bloque
 * queda en el borde de la silueta (junto a uno apagado) y lo tenía: un contorno de un texel a
 * cualquier tamaño.
 */
export function reduceColor(img: Rgba, factor: number, share: number): Rgba {
  if (factor <= 1) return img;
  const outline = outlineOf(img);
  const count = new Map<number, number>();
  const hadOutline = new Set<number>();
  const out = reduce(img, factor, share, (rgba, o, on) => {
    count.clear();
    let best = outline;
    let bestN = 0;
    for (const i of on) {
      const c = colorAt(img, i);
      if (c === outline) {
        hadOutline.add(o);
        continue;
      }
      const n = (count.get(c) ?? 0) + 1;
      count.set(c, n);
      if (n > bestN) {
        best = c;
        bestN = n;
      }
    }
    paint(rgba, o, best);
  });
  const { width, height, rgba } = out;
  const lit = (x: number, y: number) =>
    x >= 0 && y >= 0 && x < width && y < height && rgba[(y * width + x) * 4 + 3]! > 0;
  const rim: number[] = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const o = (y * width + x) * 4;
      if (!rgba[o + 3] || !hadOutline.has(o)) continue;
      if (!lit(x - 1, y) || !lit(x + 1, y) || !lit(x, y - 1) || !lit(x, y + 1)) rim.push(o);
    }
  }
  for (const o of rim) paint(rgba, o, outline);
  return out;
}

function paint(rgba: Uint8ClampedArray, o: number, c: number): void {
  rgba[o] = (c >> 16) & 255;
  rgba[o + 1] = (c >> 8) & 255;
  rgba[o + 2] = c & 255;
  rgba[o + 3] = 255;
}
