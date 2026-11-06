// Qué hay donde se toca la superficie (con Mover): primero lo que se mueve o está construido
// (peces, manadas, barcos, ciudades, campos, volcanes...; lo cuenta cada módulo de
// render/surface/), y si no, el terreno con su temperatura. Y la etiqueta que lo enseña.
import type { Rules } from '../rules/config';
import { LEVEL_LABEL, SURFACE, latitude, tileLevel, tileTemp } from '../rules/surface';
import { cityName } from '../rules/surfaceLife';
import { findCiv, type Civ } from '../sim/civ';
import { drawPortrait } from './portrait/portrait';
import type { Planet } from '../sim/planets';
import type { World } from '../sim/state';
import { drawText, measureText } from './font';
import { formatTemp } from './format';
import { planetLook } from './planetLook';
import { VIEW_H, VIEW_W } from './screen';
import { describeAt } from './surfaceCreatures';
import type { SurfaceScene } from './surfaceScene';
import { MIN_BUTTON, THEME } from './ui/widgets';

/** Píxeles de pantalla que se perdonan al dedo al tocar algo que se mueve. */
const FINGER_PX = 8;

/**
 * El texto de lo que hay en (x, y) (casillas con decimales) en el momento `time`, mirado con
 * casillas de `cell` píxeles.
 */
export function tipText(
  world: World,
  rules: Rules,
  scene: SurfaceScene,
  planet: Planet,
  x: number,
  y: number,
  time: number,
  cell: number,
): string {
  const { map, layer } = scene;
  if (map.banded) return `${planetLook(planet.type).label}: nubes`;
  const found = describeAt(scene, x, y, time, {
    civName: (id) => findCiv(world, id || null)?.name,
    cityName: (tile) => cityName(world.mapSeed, planet.id, tile),
    reach: Math.max(0.8, FINGER_PX / Math.max(1, cell)),
  });
  if (found) return found;
  const j = Math.min(map.rows - 1, Math.max(0, Math.floor(y)));
  const k = j * map.cols + (((Math.floor(x) % map.cols) + map.cols) % map.cols);
  const lat = latitude(j, map.rows);
  const temp = formatTemp(tileTemp(map.tempK, lat, map.rel[k]!, rules.surface));
  const grown = layer.growth[k]!;
  const label = layer.rivers?.[k]
    ? 'Río'
    : (SURFACE.biomes[grown >= 0 ? grown : map.biome[k]!]?.label ?? '?');
  // La altura, si el bioma no la dice ya: «Bosque (montaña)», «Mar (mar profundo)».
  const level = LEVEL_LABEL[tileLevel(map.rel[k]!, rules.surface)];
  const biome = label.toLowerCase() === level ? label : `${label} (${level})`;
  const owner = findCiv(world, layer.owner[k] || null)?.name;
  if (owner) return `${biome} · ${owner}`;
  if (layer.microbes[k]) return `${biome} con microbios · ${temp}`;
  return `${biome} · ${temp}`;
}

/** Fila de pantalla de la etiqueta (abajo, encima de los botones). */
const tipY = () => VIEW_H - 2 * MIN_BUTTON - 18;

/** El retrato de la gente de una ciudad tocada, encima de la etiqueta. */
export function drawTipPortrait(ctx: CanvasRenderingContext2D, civ: Civ): void {
  const x = Math.round(VIEW_W / 2 - 16);
  const y = tipY() - 36;
  ctx.fillStyle = THEME.panelBorder;
  ctx.fillRect(x - 1, y - 1, 34, 34);
  drawPortrait(ctx, civ, x, y);
}

/** La etiqueta abajo, en el centro, encima de los botones. */
export function drawTipLabel(ctx: CanvasRenderingContext2D, text: string): void {
  const w = measureText(text) + 8;
  const x = Math.round(VIEW_W / 2 - w / 2);
  const y = tipY();
  ctx.fillStyle = THEME.panelBorder;
  ctx.fillRect(x - 1, y - 1, w + 2, 11);
  ctx.fillStyle = '#0a0c1c';
  ctx.fillRect(x, y, w, 9);
  drawText(ctx, text, x + 4, y + 2, THEME.gold);
}
