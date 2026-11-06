// Tiles de 16 px reducidos para las zooms con casillas más pequeñas (8 y 4 px), mientras el
// diseñador no dibuje los suyos. Las hojas son de una tinta (transparente o blanco): cada bloque de
// f × f píxeles pasa a ser uno, encendido si lo están al menos `minOn` de sus f² píxeles. Así no se
// pierden las líneas finas, como pasa al dejar que la GPU coja un píxel de cada f. Puro.
import type { AtlasDef } from './Tileset';

/**
 * Cuántos píxeles de cada bloque tienen que estar encendidos, por hoja y por factor. A la mitad
 * (de 4): 3 en los objetos (se leen casas y árboles; con menos son manchas) y 2 en los bordes y la
 * espuma (con 3 la costa casi desaparece). A un cuarto (de 16): la mitad o algo menos, para que la
 * línea tramada de la costa siga viéndose.
 */
export const REDUCE_MIN_ON = {
  kenney: { 2: 3, 4: 8 },
  terrain: { 2: 2, 4: 6 },
} as const;

/** Factores de reducción que se preparan al cargar (16 → 8 y 16 → 4). */
export const REDUCE_FACTORS = [2, 4] as const;
export type ReduceFactor = (typeof REDUCE_FACTORS)[number];

/** Un píxel cuenta como encendido con esta opacidad o más. */
const OPAQUE = 128;

/**
 * Reduce `factor` veces cada tile de una hoja (RGBA, `width` de ancho) y devuelve otra hoja RGBA
 * de tiles de tile/factor sin márgenes ni separación, con las mismas columnas y filas.
 */
export function reduceSheet(
  rgba: Uint8ClampedArray,
  width: number,
  atlas: AtlasDef,
  minOn: number,
  factor = 2,
): { rgba: Uint8ClampedArray; width: number; height: number; tile: number } {
  const small = Math.floor(atlas.tile / factor);
  const outW = atlas.cols * small;
  const outH = atlas.rows * small;
  const out = new Uint8ClampedArray(outW * outH * 4);
  const step = atlas.tile + atlas.spacing;
  for (let row = 0; row < atlas.rows; row++) {
    for (let col = 0; col < atlas.cols; col++) {
      const x0 = atlas.margin + col * step;
      const y0 = atlas.margin + row * step;
      for (let y = 0; y < small; y++) {
        for (let x = 0; x < small; x++) {
          let n = 0;
          for (let dy = 0; dy < factor; dy++) {
            for (let dx = 0; dx < factor; dx++) {
              const sx = x0 + factor * x + dx;
              const sy = y0 + factor * y + dy;
              if (rgba[(sy * width + sx) * 4 + 3]! >= OPAQUE) n++;
            }
          }
          if (n < minOn) continue;
          const o = ((row * small + y) * outW + col * small + x) * 4;
          out.fill(255, o, o + 4);
        }
      }
    }
  }
  return { rgba: out, width: outW, height: outH, tile: small };
}
