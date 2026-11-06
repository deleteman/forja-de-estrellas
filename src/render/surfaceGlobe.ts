// Vista de globo de la superficie (opcional de la fase 5): el mismo mapa proyectado en un círculo
// (proyección ortográfica, el norte arriba) que gira al arrastrar. Cada píxel del círculo mira qué
// casilla tiene debajo con una tabla calculada una vez por radio; los bordes se oscurecen como en
// una esfera y la noche tapa su mitad. Las funciones de ida y vuelta (pantalla ↔ casilla) son
// puras, para que tocar y pintar funcionen igual que en el mapa plano.
import { VIEW_H, VIEW_W } from './screen';

/** Dónde va el globo en pantalla. */
export interface Globe {
  cx: number;
  cy: number;
  r: number;
}

/** El globo centrado, del tamaño que quepa con los botones alrededor. */
export function globeFrame(): Globe {
  const r = Math.floor(Math.min(VIEW_H * 0.42, VIEW_W * 0.32));
  return { cx: Math.round(VIEW_W / 2), cy: Math.round(VIEW_H / 2), r };
}

const TAU = Math.PI * 2;

/** Luz del globo: la del borde más la que gana hacia el centro (esfera iluminada de frente). */
export const GLOBE_RIM_LIGHT = 0.45;
export const GLOBE_FACE_LIGHT = 0.55;
/** Luz que queda en la cara de noche. */
export const GLOBE_NIGHT_LIGHT = 0.38;

/**
 * El punto del mapa (columna y fila con decimales) bajo un punto de la pantalla, con la columna
 * `center` mirando de frente; null si cae fuera del globo.
 */
export function globePoint(
  sx: number,
  sy: number,
  g: Globe,
  center: number,
  cols: number,
  rows: number,
): [number, number] | null {
  const dx = (sx - g.cx) / g.r;
  const dy = (sy - g.cy) / g.r;
  const d2 = dx * dx + dy * dy;
  if (d2 > 1) return null;
  const z = Math.sqrt(1 - d2);
  const lat = Math.asin(Math.max(-1, Math.min(1, -dy)));
  const lon = Math.atan2(dx, z);
  const x = (((center + (lon / TAU) * cols) % cols) + cols) % cols;
  const y = Math.min(rows - 1e-6, Math.max(0, (0.5 - lat / Math.PI) * rows));
  return [x, y];
}

/** La casilla bajo un punto de la pantalla en el globo (null si fuera). */
export function globeTile(
  sx: number,
  sy: number,
  g: Globe,
  center: number,
  cols: number,
  rows: number,
): number | null {
  const p = globePoint(sx, sy, g, center, cols, rows);
  if (!p) return null;
  return Math.floor(p[1]) * cols + (Math.floor(p[0]) % cols);
}

/** Al revés: dónde se ve en pantalla el punto (x, y) del mapa, o null si está en la cara oculta. */
export function globeScreen(
  x: number,
  y: number,
  g: Globe,
  center: number,
  cols: number,
  rows: number,
): [number, number] | null {
  const lat = (0.5 - y / rows) * Math.PI;
  let d = ((x - center) / cols) * TAU;
  d = Math.atan2(Math.sin(d), Math.cos(d));
  if (Math.cos(d) * Math.cos(lat) <= 0) return null;
  return [g.cx + g.r * Math.cos(lat) * Math.sin(d), g.cy - g.r * Math.sin(lat)];
}

/** Lo que cada píxel del círculo necesita: columna relativa al centro, fila y sombra del borde. */
interface GlobeTable {
  r: number;
  cols: number;
  rows: number;
  /** Índices de píxel dentro del círculo (en un cuadrado de 2r × 2r) y lo suyo. */
  pixel: Uint32Array;
  col: Float32Array;
  row: Uint16Array;
  shade: Float32Array;
}

let table: GlobeTable | null = null;

function tableFor(r: number, cols: number, rows: number): GlobeTable {
  if (table && table.r === r && table.cols === cols && table.rows === rows) return table;
  const size = 2 * r;
  const pixel: number[] = [];
  const col: number[] = [];
  const row: number[] = [];
  const shade: number[] = [];
  const g = { cx: r, cy: r, r };
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const p = globePoint(px + 0.5, py + 0.5, g, 0, cols, rows);
      if (!p) continue;
      const dx = (px + 0.5 - r) / r;
      const dy = (py + 0.5 - r) / r;
      pixel.push(py * size + px);
      col.push(p[0]);
      row.push(Math.floor(p[1]));
      // Más oscuro hacia el borde, como una esfera iluminada de frente.
      shade.push(
        GLOBE_RIM_LIGHT + GLOBE_FACE_LIGHT * Math.sqrt(Math.max(0, 1 - dx * dx - dy * dy)),
      );
    }
  }
  table = {
    r,
    cols,
    rows,
    pixel: Uint32Array.from(pixel),
    col: Float32Array.from(col),
    row: Uint16Array.from(row),
    shade: Float32Array.from(shade),
  };
  return table;
}

/** Colores de la escena en números (r, g, b por casilla), una vez por lista de colores. */
const rgbCache = new WeakMap<readonly string[], Uint8Array>();

function rgbOf(colors: readonly string[]): Uint8Array {
  let out = rgbCache.get(colors);
  if (out) return out;
  out = new Uint8Array(colors.length * 3);
  colors.forEach((c, k) => {
    const v = parseInt(c.slice(1, 7), 16) || 0;
    out![k * 3] = (v >> 16) & 255;
    out![k * 3 + 1] = (v >> 8) & 255;
    out![k * 3 + 2] = v & 255;
  });
  rgbCache.set(colors, out);
  return out;
}

type GlobeCanvas = OffscreenCanvas | HTMLCanvasElement;
let canvas: GlobeCanvas | null = null;

function canvasFor(size: number): GlobeCanvas | null {
  if (canvas && canvas.width === size) return canvas;
  if (typeof OffscreenCanvas !== 'undefined') canvas = new OffscreenCanvas(size, size);
  else if (typeof document !== 'undefined') {
    canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
  } else canvas = null;
  return canvas;
}

/**
 * Pinta los colores del mapa (`colors`, una casilla cada uno) en el globo, con la columna
 * `center` de frente y la noche en las columnas de `isNight`. False si no hay lienzo (Node).
 */
export function drawGlobe(
  ctx: CanvasRenderingContext2D,
  colors: readonly string[],
  cols: number,
  rows: number,
  g: Globe,
  center: number,
  isNight: (col: number) => boolean,
): boolean {
  const size = 2 * g.r;
  const c = canvasFor(size);
  const gc = c?.getContext('2d') as CanvasRenderingContext2D | null | undefined;
  if (!c || !gc) return false;
  const t = tableFor(g.r, cols, rows);
  const rgb = rgbOf(colors);
  const img = gc.createImageData(size, size);
  const data = img.data;
  for (let n = 0; n < t.pixel.length; n++) {
    const i = Math.floor((t.col[n]! + center) % cols);
    const k = t.row[n]! * cols + i;
    const shade = t.shade[n]! * (isNight(i) ? GLOBE_NIGHT_LIGHT : 1);
    const o = t.pixel[n]! * 4;
    data[o] = rgb[k * 3]! * shade;
    data[o + 1] = rgb[k * 3 + 1]! * shade;
    data[o + 2] = rgb[k * 3 + 2]! * shade;
    data[o + 3] = 255;
  }
  gc.putImageData(img, 0, 0);
  ctx.drawImage(c as CanvasImageSource, g.cx - g.r, g.cy - g.r);
  return true;
}
