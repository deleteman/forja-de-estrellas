// Lo que se dibuja en cada fotograma encima del mapa: cada cosa de SURFACE_ENTITIES en su capa
// (bajo la noche lo que vive y se mueve; encima, las luces y las ciudades). Y qué hay bajo un
// toque, preguntando a cada una en orden. Solo dibuja (y describe).
import { SURFACE_ENTITIES } from './surface/registry';
import type { TownsEnv } from './surface/buildings';
import type { FaunaView } from './surface/fauna';
import type { DescribeEnv, DrawEnv, DrawLayer } from './surface/types';
import type { Painter, PixelCtx } from './painter';
import type { SceneFrame, SurfaceScene } from './surfaceScene';

export interface DetailOptions {
  layer: DrawLayer;
  /** La miniatura de la ficha no enseña lo que se mueve (no se distinguiría). */
  creatures: boolean;
  shimmerShare: number;
  /** Con quién se pide lo que no son puntos (tiles, capa de luz). Sin él, todo son puntos. */
  painter?: Painter;
  /** El suelo ya lleva tiles (ver DrawEnv.tiled). */
  tiled?: boolean;
  /** El plano de los pueblos (fase 11), si su capa se ve. */
  towns?: TownsEnv;
  /** Los animales de cerca (fase 11, hito 7), si su capa se ve. */
  fauna?: FaunaView;
}

/** Lo que solo es adorno vivo: se salta en la miniatura. */
const CREATURES = new Set(['ports', 'fish', 'herds', 'shimmer', 'volcano', 'fauna']);

export function drawLifeDetails(
  ctx: PixelCtx,
  scene: SurfaceScene,
  f: SceneFrame,
  time: number,
  isNight: (col: number) => boolean,
  opts: DetailOptions,
): void {
  const { map } = scene;
  if (map.banded) return;
  const unit = Math.max(1, Math.round(Math.min(f.cw, f.ch) / 4));
  const rowY = (k: number) => f.y + Math.floor(k / map.cols) * f.ch;
  const mapW = map.cols * f.cw;
  const viewH = f.y + map.rows * f.ch;
  const env: DrawEnv = {
    ctx,
    tiled: opts.tiled === true,
    ...(opts.painter ? { painter: opts.painter } : {}),
    scene,
    frame: f,
    time,
    isNight,
    unit,
    shimmerShare: opts.shimmerShare,
    ...(opts.towns ? { towns: opts.towns } : {}),
    ...(opts.fauna ? { fauna: opts.fauna } : {}),
    at(k, dx, dy, color, size = unit) {
      const y = Math.round(rowY(k) + f.ch / 2 + dy * f.ch - size / 2);
      if (y + size < 0 || y > viewH) return;
      ctx.fillStyle = color;
      // Las columnas donde cae (varias si el mapa se repite a lo ancho), sin crear listas.
      let x = ((((k % map.cols) - f.scroll) % map.cols) + map.cols) % map.cols;
      for (x *= f.cw; x < f.width; x += mapW) {
        ctx.fillRect(Math.round(f.x + x + f.cw / 2 + dx * f.cw - size / 2), y, size, size);
      }
    },
  };
  for (const e of SURFACE_ENTITIES) {
    if (!e.draw || (e.layer ?? 'under') !== opts.layer) continue;
    if (!opts.creatures && CREATURES.has(e.id)) continue;
    if (e.glow) opts.painter?.layer('light');
    e.draw(env);
    if (e.glow) opts.painter?.layer('base');
  }
}

/** Qué hay en (x, y) (casillas con decimales): lo primero de SURFACE_ENTITIES que lo diga. */
export function describeAt(
  scene: SurfaceScene,
  x: number,
  y: number,
  time: number,
  env: DescribeEnv,
): string | null {
  if (scene.map.banded) return null;
  for (const e of SURFACE_ENTITIES) {
    const text = e.describe?.(scene, x, y, time, env);
    if (text) return text;
  }
  return null;
}
