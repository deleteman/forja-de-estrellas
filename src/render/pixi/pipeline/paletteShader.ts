// El shader del filtro de paleta: cada píxel de la textura interna pasa al color más cercano de los
// 32 de data/palette.json, con la misma distancia «redmean» que Palette.ts (colorDistance). Así lo
// que mezclan el brillo, las transparencias y los shaders no se sale de la paleta. Solo texto: no
// importa pixi.js, así las pruebas lo miran en Node.
import { PALETTE_SIZE } from '../assets/Palette';

export const PALETTE_VERTEX = `
in vec2 aPosition;
out vec2 vTextureCoord;
uniform vec4 uInputSize;
uniform vec4 uOutputFrame;
uniform vec4 uOutputTexture;
void main() {
  vec2 position = aPosition * uOutputFrame.zw + uOutputFrame.xy;
  position.x = position.x * (2.0 / uOutputTexture.x) - 1.0;
  position.y = position.y * (2.0 * uOutputTexture.z / uOutputTexture.y) - uOutputTexture.z;
  gl_Position = vec4(position, 0.0, 1.0);
  vTextureCoord = aPosition * (uOutputFrame.zw * uInputSize.zw);
}`;

export const PALETTE_FRAGMENT = `
in vec2 vTextureCoord;
out vec4 finalColor;
uniform sampler2D uTexture;
uniform highp vec3 uPalette[${PALETTE_SIZE}];
void main() {
  vec4 src = texture(uTexture, vTextureCoord);
  if (src.a <= 0.0) { finalColor = src; return; }
  // De vuelta a 0..255 sin la transparencia multiplicada.
  highp vec3 c = src.rgb / src.a * 255.0;
  highp float best = 1e20;
  highp vec3 pick = c;
  for (int i = 0; i < ${PALETTE_SIZE}; i++) {
    highp vec3 p = uPalette[i];
    highp float rm = (c.r + p.r) * 0.5;
    highp vec3 d = c - p;
    highp float dist = (2.0 + rm / 256.0) * d.r * d.r + 4.0 * d.g * d.g
      + (2.0 + (255.0 - rm) / 256.0) * d.b * d.b;
    if (dist < best) { best = dist; pick = p; }
  }
  finalColor = vec4(pick / 255.0 * src.a, src.a);
}`;

/** Los colores de la paleta como lista plana r, g, b (0..255) para el uniform. */
export function paletteUniform(values: readonly number[]): Float32Array {
  const out = new Float32Array(PALETTE_SIZE * 3);
  values.slice(0, PALETTE_SIZE).forEach((v, i) => {
    out[i * 3] = (v >> 16) & 255;
    out[i * 3 + 1] = (v >> 8) & 255;
    out[i * 3 + 2] = v & 255;
  });
  return out;
}
