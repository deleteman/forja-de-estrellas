// Mini mapa pixel de un planeta para su ficha: la miniatura de su superficie (fase 5). Terreno,
// vida y territorios salen de la misma escena que la vista de superficie (surfaceScene.ts); aquí
// se reducen a cols × rows casillas de MAP_CELL píxeles. Encima, la noche que avanza y las
// ciudades con sus luces, humo, satélites y naves. Solo dibuja.
import { drawLifeDetails } from './surfaceCreatures';
import type { SurfaceScene } from './surfaceScene';

/** Tamaño de cada casilla del mini mapa en píxeles. */
export const MAP_CELL = 2;

/** Colores de la miniatura: la casilla de la superficie que cae en cada una. */
export function thumbnailColors(scene: SurfaceScene, cols: number, rows: number): string[] {
  const { map } = scene;
  const out: string[] = [];
  for (let j = 0; j < rows; j++) {
    const sj = Math.min(map.rows - 1, Math.floor(((j + 0.5) * map.rows) / rows));
    for (let i = 0; i < cols; i++) {
      const si = Math.min(map.cols - 1, Math.floor(((i + 0.5) * map.cols) / cols));
      out.push(scene.colors[sj * map.cols + si] ?? '#000000');
    }
  }
  return out;
}

/** Un lienzo fuera de pantalla donde guardar el fondo (null si no hay, como en Node). */
function offscreen(w: number, h: number): OffscreenCanvas | HTMLCanvasElement | null {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  if (typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }
  return null;
}

type Canvas2D = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

function paint(ctx: Canvas2D, colors: string[], cols: number, x: number, y: number): void {
  for (let k = 0; k < colors.length; k++) {
    ctx.fillStyle = colors[k]!;
    ctx.fillRect(
      x + (k % cols) * MAP_CELL,
      y + Math.floor(k / cols) * MAP_CELL,
      MAP_CELL,
      MAP_CELL,
    );
  }
}

/** El fondo de la ficha abierta: solo se repinta cuando cambia la escena o el tamaño. */
let cached: { key: string; colors: string[]; image: CanvasImageSource | null } | null = null;

/** Veces que se ha repintado el fondo (para las pruebas de rendimiento). */
export let basePaints = 0;

/**
 * Dibuja el mini mapa en (x, y) con cols × rows casillas. El fondo se pinta una vez y se guarda;
 * en cada fotograma solo se añaden la noche (que avanza con `time`) y las ciudades.
 */
export function drawPlanetMap(
  ctx: CanvasRenderingContext2D,
  scene: SurfaceScene | null,
  x: number,
  y: number,
  cols: number,
  rows: number,
  time: number,
): void {
  if (!scene) return;
  const key = `${scene.key}@${cols}x${rows}`;
  if (cached?.key !== key) {
    basePaints++;
    const colors = thumbnailColors(scene, cols, rows);
    const canvas = offscreen(cols * MAP_CELL, rows * MAP_CELL);
    const c = canvas?.getContext('2d') as Canvas2D | null | undefined;
    if (canvas && c) paint(c, colors, cols, 0, 0);
    cached = { key, colors, image: canvas && c ? canvas : null };
  }
  if (cached.image) ctx.drawImage(cached.image, x, y);
  else paint(ctx, cached.colors, cols, x, y);

  // La noche: una franja de medio mapa que avanza (en dos trozos si da la vuelta).
  const w = cols * MAP_CELL;
  const h = rows * MAP_CELL;
  const start = Math.floor(((time * 0.04) % 1) * cols) * MAP_CELL;
  const half = Math.floor(cols / 2) * MAP_CELL;
  ctx.fillStyle = 'rgba(0, 0, 12, 0.6)';
  ctx.fillRect(x + start, y, Math.min(half, w - start), h);
  if (start + half > w) ctx.fillRect(x, y, start + half - w, h);
  const { map } = scene;
  const cw = w / map.cols;
  const isNight = (col: number) => {
    const px = col * cw;
    return px >= start ? px < start + half : px + w < start + half;
  };
  const frame = { x, y, cw, ch: h / map.rows, scroll: 0, width: w };
  // En la miniatura solo la red de luces de noche (lo que se mueve no se distinguiría).
  drawLifeDetails(ctx, scene, frame, time, isNight, {
    layer: 'over',
    creatures: false,
    shimmerShare: 0,
  });
}
