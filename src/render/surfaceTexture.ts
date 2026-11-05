// La imagen de fondo de la superficie, con textura: cada casilla se pinta con TEXTURE_PX × TEXTURE_PX
// píxeles y la primera cosa de SURFACE_ENTITIES que la reclama le pone su dibujo (árboles, surcos,
// casas, volcán). Se hace una vez por escena, no en cada fotograma, y se escribe píxel a píxel en
// un ImageData (decenas de miles de fillRect serían lentos en el móvil). Solo dibuja.
import { SURFACE_ENTITIES } from './surface/registry';
import type { Dot } from './surface/types';
import type { SurfaceScene } from './surfaceScene';

export { isForest } from './surface/forest';

/** Píxeles de la imagen por casilla. */
export const TEXTURE_PX = 4;

type Canvas2D = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

const PAINTERS = SURFACE_ENTITIES.filter((e) => e.paintTile);

const rgbCache = new Map<string, number>();

/** '#rrggbb' → 0xrrggbb (recordado: los colores se repiten mucho). */
export function rgbOf(color: string): number {
  let v = rgbCache.get(color);
  if (v === undefined) {
    const hex = color.startsWith('#') ? color.slice(1) : color;
    const full = hex.length === 3 ? [...hex].map((c) => c + c).join('') : hex.slice(0, 6);
    v = parseInt(full, 16) || 0;
    rgbCache.set(color, v);
  }
  return v;
}

/** Pinta la escena entera en (0, 0), con `px` píxeles por casilla. */
export function paintScene(ctx: Canvas2D, scene: SurfaceScene, px = TEXTURE_PX): void {
  const { map, colors } = scene;
  const w = map.cols * px;
  const h = map.rows * px;
  const image = typeof ctx.createImageData === 'function' ? ctx.createImageData(w, h) : undefined;
  if (!image?.data) {
    paintWithRects(ctx, scene, px);
    return;
  }
  const data = image.data;
  const put = (x: number, y: number, rgb: number) => {
    const i = (y * w + x) * 4;
    data[i] = (rgb >> 16) & 255;
    data[i + 1] = (rgb >> 8) & 255;
    data[i + 2] = rgb & 255;
    data[i + 3] = 255;
  };
  for (let k = 0; k < colors.length; k++) {
    const rgb = rgbOf(colors[k]!);
    const x0 = (k % map.cols) * px;
    const y0 = Math.floor(k / map.cols) * px;
    for (let y = 0; y < px; y++) for (let x = 0; x < px; x++) put(x0 + x, y0 + y, rgb);
  }
  if (!map.banded && px >= 4) {
    for (let k = 0; k < colors.length; k++) {
      const x0 = (k % map.cols) * px;
      const y0 = Math.floor(k / map.cols) * px;
      const dot: Dot = (x, y, color) => {
        if (x >= 0 && y >= 0 && x < px && y < px) put(x0 + x, y0 + y, rgbOf(color));
      };
      for (const e of PAINTERS) if (e.paintTile!(scene, k, px, dot)) break;
    }
  }
  ctx.putImageData(image, 0, 0);
}

/** Lo mismo con fillRect (donde no hay ImageData, como en las pruebas). */
function paintWithRects(ctx: Canvas2D, scene: SurfaceScene, px: number): void {
  const { map, colors } = scene;
  for (let k = 0; k < colors.length; k++) {
    ctx.fillStyle = colors[k]!;
    ctx.fillRect((k % map.cols) * px, Math.floor(k / map.cols) * px, px, px);
  }
  if (map.banded || px < 4) return;
  for (let k = 0; k < colors.length; k++) {
    const x0 = (k % map.cols) * px;
    const y0 = Math.floor(k / map.cols) * px;
    const dot: Dot = (x, y, color) => {
      if (x < 0 || y < 0 || x >= px || y >= px) return;
      ctx.fillStyle = color;
      ctx.fillRect(x0 + x, y0 + y, 1, 1);
    };
    for (const e of PAINTERS) if (e.paintTile!(scene, k, px, dot)) break;
  }
}
