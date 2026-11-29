// Volcán: cada mancha de casillas de volcán es una montaña (volcanoShape.ts) con la ladera a la luz
// y a la sombra, un cráter de lava en la cima y coladas que bajan. Encima, solo desde la cima: la
// boca que brilla a ratos, una columna de humo que crece con el volcán y bombas de lava.
import { biomeIndex } from '../../rules/surface';
import { tileHash } from '../../rules/surfaceDecor';
import { LIFE_LOOK } from '../../rules/surfaceLife';
import { sceneTiles, tileOf, type DrawEnv, type SurfaceEntity } from './types';
import {
  PART,
  STEPS,
  slopeColor,
  volcanoColor,
  volcanoShapeOf,
  type Volcano,
} from './volcanoShape';

const VOLCANO = biomeIndex('volcano');

/** Bocanadas de humo de un volcán: más cuanto más alto (2 a 6). */
export function smokePuffs(height: number): number {
  return 2 + Math.min(4, Math.floor(height));
}

/** El cono de antes, para un volcán de una o dos casillas (no hay sitio para una montaña). */
function tinyCone(
  cols: number,
  k: number,
  px: number,
  dot: (x: number, y: number, c: string) => void,
) {
  for (let y = 0; y < px; y++) {
    const w = Math.max(1, Math.round(((y + 1) / px) * px));
    const x0 = Math.floor((px - w) / 2);
    for (let x = x0; x < x0 + w; x++)
      dot(x, y, y === 0 ? LIFE_LOOK.volcanoLava : LIFE_LOOK.volcanoRock);
  }
  const side = tileHash(cols, k, 0, 31) < 0.5 ? -1 : 1;
  const mid = Math.floor(px / 2);
  for (let y = 1; y < px; y++) dot(mid + Math.floor((y * side) / 2), y, LIFE_LOOK.volcanoLava);
}

function drawVolcano(env: DrawEnv, v: Volcano): void {
  const { ctx, time, unit } = env;
  const h = tileHash(env.scene.map.cols, v.summit, 0, 37);
  const big = Math.min(3, Math.floor(v.height / 2));
  // La boca brilla y se apaga, cada volcán a su ritmo.
  const glow = 0.5 + 0.5 * Math.sin(time * 4 + h * 20);
  ctx.globalAlpha = 0.35 + 0.65 * glow;
  env.at(v.summit, 0, 0, LIFE_LOOK.volcanoGlow, unit * (1 + big));
  ctx.globalAlpha = 1;
  // Columna de humo: bocanadas que suben desde la cima, se ensanchan, se van con el viento y se
  // deshacen.
  const puffs = smokePuffs(v.height);
  const tall = 1.5 + v.height * 0.6;
  const wind = h < 0.5 ? -1 : 1;
  for (let i = 0; i < puffs; i++) {
    const rise = (time * 0.3 + i / puffs + h) % 1;
    ctx.globalAlpha = 0.75 * (1 - rise);
    const dx = wind * rise * rise * tall * 0.6 + Math.sin(time * 1.3 + i * 2 + h * 9) * 0.15;
    env.at(
      v.summit,
      dx,
      -0.3 - rise * tall,
      LIFE_LOOK.smoke,
      unit * (1 + Math.round(rise * (1 + big))),
    );
  }
  ctx.globalAlpha = 1;
  // Bombas de lava: saltan de la boca en arco y caen por la ladera.
  if (v.height < 2) return;
  for (let i = 0; i < 2; i++) {
    const p = (time * 0.7 + i * 0.47 + h * 3) % 1;
    if (p > 0.6) continue;
    const t = p / 0.6;
    const side =
      tileHash(env.scene.map.cols, v.summit, i + Math.floor(time * 0.7 + i * 0.47 + h * 3), 43) <
      0.5
        ? -1
        : 1;
    const reach = 0.5 + v.height * 0.25;
    env.at(
      v.summit,
      side * t * reach,
      -4 * t * (1 - t) * (0.5 + v.height * 0.2),
      LIFE_LOOK.volcanoGlow,
      unit,
    );
  }
}

export const volcano: SurfaceEntity = {
  id: 'volcano',
  paintTile(scene, k, px, dot) {
    if (scene.map.biome[k] !== VOLCANO) return false;
    const shape = volcanoShapeOf(scene);
    const { cols } = scene.map;
    const own = shape.volcanoes.find((v) => v.summit === k);
    if (own && own.tiles <= 2) {
      tinyCone(cols, k, px, dot);
      return true;
    }
    const part = shape.part[k]!;
    // La colada es una franja por el medio de la casilla, en la dirección en que baja.
    const dir = part === PART.flow || part === PART.crust ? STEPS[shape.flowDir[k]!] : undefined;
    const band = dir ? volcanoColor(shape, k)! : null;
    const len = dir ? Math.hypot(dir[0], dir[1]) : 1;
    for (let y = 0; y < px; y++) {
      for (let x = 0; x < px; x++) {
        const cx = x + 0.5 - px / 2;
        const cy = y + 0.5 - px / 2;
        if (dir && band && Math.abs(cx * dir[1] - cy * dir[0]) / len <= px * 0.22) {
          dot(x, y, band);
          continue;
        }
        const jitter = tileHash(cols, k, x + y * px, 47);
        const color = dir ? slopeColor(shape, k, jitter) : volcanoColor(shape, k, jitter)!;
        dot(x, y, color);
      }
    }
    return true;
  },
  /** En Pixi el suelo lleva tiles: el color de la montaña y el icono del volcán solo en la cima. */
  tileLook(scene, k) {
    if (scene.map.biome[k] !== VOLCANO) return null;
    const shape = volcanoShapeOf(scene);
    return { fill: volcanoColor(shape, k)!, prop: shape.volcanoes.some((v) => v.summit === k) };
  },
  layer: 'under',
  draw(env) {
    const { scene } = env;
    if (sceneTiles(scene, 'volcano', (k) => scene.map.biome[k] === VOLCANO).length === 0) return;
    for (const v of volcanoShapeOf(scene).volcanoes) drawVolcano(env, v);
  },
  describe(scene, x, y) {
    const k = tileOf(scene, x, y);
    if (k === null || scene.map.biome[k] !== VOLCANO) return null;
    const shape = volcanoShapeOf(scene);
    const part = shape.part[k];
    const tiny = shape.volcanoes.some((v) => v.summit === k && v.tiles <= 2);
    if (part === PART.lava && !tiny) return 'Volcán activo: cráter';
    if (part === PART.flow) return 'Volcán activo: colada de lava';
    return 'Volcán activo';
  },
};
