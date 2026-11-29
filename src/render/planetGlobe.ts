// Planeta de cerca en la vista de sistema: desde GLOBE_FROM_R píxeles de radio deja de ser un disco
// liso y enseña su superficie de verdad (los colores de su escena, surfaceScene.ts: continentes,
// mares, hielo, ciudades, las bandas de un gigante) proyectada como un globo que gira, con la misma
// proyección ortográfica que la vista de globo (surfaceGlobe.ts). Cada radio tiene su tabla de
// muestras (se calcula una vez) y se pinta por tramos de igual color: pocos rectángulos. La luz y
// la sombra las pone después shadePlanet, como a cualquier planeta. Dibuja por PixelCtx (Canvas y
// Pixi igual).
import type { PixelCtx } from './painter';

/** Desde este radio (px) el planeta se dibuja como globo con su superficie. */
export const GLOBE_FROM_R = 9;
/** Desde este radio cada muestra cubre 2 × 2 píxeles (pocos rectángulos en los planetas enormes). */
export const GLOBE_BLOCK_FROM_R = 36;
/** Columnas del mapa que gira por segundo de reloj (192 columnas: una vuelta en ~1 minuto). */
export const GLOBE_SPIN_COLS_PER_S = 3;

const TAU = Math.PI * 2;

/** Lo que necesita el globo de la superficie: sus colores por casilla y el tamaño del mapa. */
export interface GlobeSurface {
  colors: readonly string[];
  cols: number;
  rows: number;
}

/** Una fila de muestras: fila de pantalla, alto, y por cada muestra su x, ancho, longitud y fila. */
interface GlobeRow {
  dy: number;
  h: number;
  xs: Int16Array;
  ws: Int8Array;
  /** Longitud de cada muestra en fracción de vuelta (−0,25 a 0,25: la cara que se ve). */
  lon: Float32Array;
  /** Latitud como fracción de filas del mapa (0 arriba, 1 abajo). */
  lat: Float32Array;
}

const tables = new Map<number, GlobeRow[]>();

/** Ancho de media fila de un disco de radio r, igual que drawDisc y shadePlanet. */
export function discHalfWidth(r: number, dy: number): number {
  return Math.floor(Math.sqrt(Math.max(0, r * r - dy * dy + r * 0.5)));
}

/** La tabla de muestras de un globo de radio r (en caché). */
export function globeTable(r: number): GlobeRow[] {
  const hit = tables.get(r);
  if (hit) return hit;
  const block = r >= GLOBE_BLOCK_FROM_R ? 2 : 1;
  const out: GlobeRow[] = [];
  for (let dy = -r; dy <= r; dy += block) {
    const h = Math.min(block, r - dy + 1);
    // El ancho de la fila más estrecha del bloque: nada se sale del disco que sombrea shadePlanet.
    const w = discHalfWidth(r, Math.max(Math.abs(dy), Math.abs(dy + h - 1)));
    const n = Math.ceil((2 * w + 1) / block);
    const row: GlobeRow = {
      dy,
      h,
      xs: new Int16Array(n),
      ws: new Int8Array(n),
      lon: new Float32Array(n),
      lat: new Float32Array(n),
    };
    const ny = Math.max(-1, Math.min(1, (dy + (h - 1) / 2) / (r + 0.5)));
    for (let i = 0; i < n; i++) {
      const x = -w + i * block;
      const bw = Math.min(block, w - x + 1);
      const nx = Math.max(-1, Math.min(1, (x + (bw - 1) / 2) / (r + 0.5)));
      const z = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
      row.xs[i] = x;
      row.ws[i] = bw;
      row.lon[i] = Math.atan2(nx, Math.max(z, 1e-6)) / TAU;
      row.lat[i] = 0.5 + Math.asin(ny) / Math.PI;
    }
    out.push(row);
  }
  tables.set(r, out);
  return out;
}

/**
 * Pinta el globo de radio r en (cx, cy) con la columna `center` del mapa mirando de frente. Junta
 * las muestras seguidas del mismo color en un solo rectángulo. Devuelve cuántos ha pintado.
 */
export function drawGlobeDisc(
  ctx: PixelCtx,
  s: GlobeSurface,
  cx: number,
  cy: number,
  r: number,
  center: number,
): number {
  let rects = 0;
  const { cols, rows, colors } = s;
  for (const row of globeTable(r)) {
    let runColor = '';
    let runX = 0;
    let runW = 0;
    const flush = () => {
      if (runW <= 0) return;
      ctx.fillStyle = runColor;
      ctx.fillRect(cx + runX, cy + row.dy, runW, row.h);
      rects++;
    };
    for (let i = 0; i < row.xs.length; i++) {
      const col = (((Math.floor(center + row.lon[i]! * cols) % cols) + cols) % cols) | 0;
      const rr = Math.min(rows - 1, Math.max(0, Math.floor(row.lat[i]! * rows)));
      const color = colors[rr * cols + col] ?? '#000000';
      if (color === runColor && runX + runW === row.xs[i]) {
        runW += row.ws[i]!;
        continue;
      }
      flush();
      runColor = color;
      runX = row.xs[i]!;
      runW = row.ws[i]!;
    }
    flush();
  }
  return rects;
}

/** Columna que mira de frente a esta hora (gira despacio, cada planeta desde su ángulo). */
export function globeCenter(planetAngle: number, clock: number, cols: number): number {
  return (planetAngle / TAU) * cols + clock * GLOBE_SPIN_COLS_PER_S;
}
