// Los shaders de la lente de los agujeros negros (un filtro de Pixi sobre la región). Solo texto:
// no importa pixi.js, así las pruebas los miran en Node.
import { MAX_LENSES } from './shaderFx';

export const LENS_VERTEX = `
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

/**
 * Cada lente: centro (px), radio (px) y fuerza. Lo de dentro se toma más cerca del centro, con la
 * misma cuenta que lensPull. Los uniforms que también usa el de vértice van con highp: si la
 * precisión no coincide, el programa no enlaza y la región sale en negro.
 */
export const LENS_FRAGMENT = `
in vec2 vTextureCoord;
out vec4 finalColor;
uniform sampler2D uTexture;
uniform highp vec4 uInputSize;
uniform highp vec4 uOutputFrame;
uniform highp vec4 uLenses[${MAX_LENSES}];
uniform float uCount;
void main() {
  vec2 px = vTextureCoord * uInputSize.xy + uOutputFrame.xy;
  vec2 src = px;
  for (int i = 0; i < ${MAX_LENSES}; i++) {
    if (float(i) >= uCount) break;
    vec4 lens = uLenses[i];
    vec2 d = px - lens.xy;
    float dist = length(d);
    if (dist < lens.z) {
      float k = 1.0 - dist / lens.z;
      src -= d * (lens.w * k * k);
    }
  }
  finalColor = texture(uTexture, (src - uOutputFrame.xy) * uInputSize.zw);
}`;
