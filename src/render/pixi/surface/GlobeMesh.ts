// La vista de globo en Pixi: un cuadrado de 2r × 2r con un shader de fragmento que hace la misma
// proyección ortográfica que el Canvas (surfaceGlobe.ts, globePoint): cada píxel mira qué casilla
// tiene debajo en la textura de colores, se oscurece hacia el borde y en la cara de noche.
import { Geometry, GlProgram, Mesh, Shader, Texture, UniformGroup } from 'pixi.js';
import {
  GLOBE_FACE_LIGHT,
  GLOBE_NIGHT_LIGHT,
  GLOBE_RIM_LIGHT,
  type Globe,
} from '../../surfaceGlobe';
import type { SurfaceScene } from '../../surfaceScene';
import { colorTexture } from './colorTexture';

const VERTEX = `
in vec2 aPosition;
in vec2 aUV;
out vec2 vUV;
uniform mat3 uProjectionMatrix;
uniform mat3 uWorldTransformMatrix;
uniform mat3 uTransformMatrix;
void main() {
  mat3 mvp = uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix;
  gl_Position = vec4((mvp * vec3(aPosition, 1.0)).xy, 0.0, 1.0);
  vUV = aUV;
}`;

const float = (n: number) => n.toFixed(4);

const FRAGMENT = `
in vec2 vUV;
out vec4 finalColor;
uniform sampler2D uMap;
uniform float uCenter;
uniform float uCols;
uniform float uRows;
uniform float uNight;
void main() {
  vec2 d = vUV * 2.0 - 1.0;
  float d2 = dot(d, d);
  if (d2 > 1.0) discard;
  float z = sqrt(1.0 - d2);
  float lat = asin(clamp(-d.y, -1.0, 1.0));
  float lon = atan(d.x, z);
  float x = mod(uCenter + lon / 6.28318531 * uCols, uCols);
  float y = clamp((0.5 - lat / 3.14159265) * uRows, 0.0, uRows - 0.001);
  float i = floor(x);
  vec3 c = texture(uMap, vec2((i + 0.5) / uCols, (floor(y) + 0.5) / uRows)).rgb;
  float light = ${float(GLOBE_RIM_LIGHT)} + ${float(GLOBE_FACE_LIGHT)} * z;
  if (mod(i - uNight, uCols) < uCols * 0.5) light *= ${float(GLOBE_NIGHT_LIGHT)};
  finalColor = vec4(c * light, 1.0);
}`;

export interface GlobeDraw {
  scene: SurfaceScene;
  globe: Globe;
  /** Columna de frente y primera columna de la noche. */
  center: number;
  night: number;
}

export class PixiGlobe {
  readonly root: Mesh<Geometry, Shader>;
  private readonly uniforms: UniformGroup<{
    uCenter: { value: number; type: 'f32' };
    uCols: { value: number; type: 'f32' };
    uRows: { value: number; type: 'f32' };
    uNight: { value: number; type: 'f32' };
  }>;
  private map: Texture | null = null;

  constructor() {
    const geometry = new Geometry({
      attributes: {
        aPosition: [0, 0, 1, 0, 1, 1, 0, 1],
        aUV: [0, 0, 1, 0, 1, 1, 0, 1],
      },
      indexBuffer: [0, 1, 2, 0, 2, 3],
    });
    this.uniforms = new UniformGroup({
      uCenter: { value: 0, type: 'f32' },
      uCols: { value: 1, type: 'f32' },
      uRows: { value: 1, type: 'f32' },
      uNight: { value: 0, type: 'f32' },
    });
    const shader = new Shader({
      glProgram: GlProgram.from({ vertex: VERTEX, fragment: FRAGMENT, name: 'surface-globe' }),
      // La textura se declara ya (blanca) para que el shader la tenga enlazada; luego se cambia.
      resources: { globeUniforms: this.uniforms, uMap: Texture.WHITE.source },
    });
    this.root = new Mesh({ geometry, shader });
  }

  render(d: GlobeDraw): void {
    const tex = colorTexture(d.scene);
    if (tex !== this.map) {
      this.root.shader!.resources.uMap = tex.source;
      this.map = tex;
    }
    const u = this.uniforms.uniforms;
    u.uCenter = d.center;
    u.uCols = d.scene.map.cols;
    u.uRows = d.scene.map.rows;
    u.uNight = d.night;
    const { cx, cy, r } = d.globe;
    this.root.position.set(cx - r, cy - r);
    this.root.scale.set(2 * r);
  }

  destroy(): void {
    this.root.destroy();
  }
}
