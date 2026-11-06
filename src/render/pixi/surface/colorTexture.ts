// El mapa de colores de una escena (una casilla = un píxel, colores ajustados a la paleta) como
// textura sin suavizado: de ella salen las bandas de los gigantes y el globo.
import { Texture } from 'pixi.js';
import type { SurfaceScene } from '../../surfaceScene';
import { PALETTE } from '../assets/Palette';

let cached: { colors: readonly string[]; texture: Texture } | null = null;

/** La textura de colores de la escena (se rehace solo si cambian sus colores). */
export function colorTexture(scene: SurfaceScene): Texture {
  if (cached?.colors === scene.colors) return cached.texture;
  cached?.texture.destroy(true);
  const { cols, rows } = scene.map;
  const canvas = document.createElement('canvas');
  canvas.width = cols;
  canvas.height = rows;
  const g = canvas.getContext('2d')!;
  const img = g.createImageData(cols, rows);
  scene.colors.forEach((css, k) => {
    const c = PALETTE.snap(css);
    img.data[k * 4] = (c >> 16) & 255;
    img.data[k * 4 + 1] = (c >> 8) & 255;
    img.data[k * 4 + 2] = c & 255;
    img.data[k * 4 + 3] = 255;
  });
  g.putImageData(img, 0, 0);
  const texture = Texture.from(canvas);
  texture.source.scaleMode = 'nearest';
  cached = { colors: scene.colors, texture };
  return texture;
}
