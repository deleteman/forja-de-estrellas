// Dibuja el tiempo de la superficie (rules/weather.ts): el hielo que el invierno añade a los
// casquetes y las nubes que pasan. Las nubes son una imagen de una tinta por planeta, del tamaño de
// la rejilla, y cada fotograma solo se desplazan (dos o tres copias); el Painter la guarda en caché
// (en Node no hay lienzo y no se dibujan). Solo dibuja.
import type { Rules } from '../rules/config';
import { SURFACE } from '../rules/surface';
import { LIFE_LOOK } from '../rules/surfaceLife';
import {
  cloudMask,
  cloudMaskFine,
  cloudOffset,
  frozenMask,
  iceNow,
  seasonalIce,
  seasonStepTime,
  type SeasonalIce,
} from '../rules/weather';
import type { MaskImage, Painter, PixelCtx } from './painter';
import { columnsOf, type SceneFrame, type SurfaceScene } from './surfaceScene';

/** Tamaño del mapa (el de un planeta o el de una luna). */
type MapSize = { cols: number; rows: number };

const iceCache = new WeakMap<SurfaceScene, SeasonalIce[]>();

const colorOf = (id: string) => SURFACE.biomes.find((b) => b.id === id)?.color ?? '#ffffff';

/** Las casillas que se pueden helar en invierno (una vez por escena). */
function seasonalOf(scene: SurfaceScene, rules: Rules): SeasonalIce[] {
  let list = iceCache.get(scene);
  if (!list) iceCache.set(scene, (list = seasonalIce(scene.map, rules.surface)));
  return list;
}

/** El hielo del invierno ahora: máscara (rules/weather.ts FROZEN) y una clave de lo que tiene. */
export interface Frozen {
  mask: Uint8Array;
  key: string;
}

const frozenCache = new WeakMap<SurfaceScene, { step: number; frozen: Frozen }>();
const NO_ICE: Frozen = { mask: new Uint8Array(0), key: '' };

/**
 * Las casillas heladas por el invierno en el momento `time` (a saltos de weather.seasonSteps), para
 * que el suelo dibujado (tileLooks) las pinte como nieve o mar helado con todo su detalle. La clave
 * solo cambia si cambia alguna casilla: con ella se sabe si hay que rehacer el suelo.
 */
export function frozenTiles(scene: SurfaceScene, time: number, rules: Rules): Frozen {
  if (scene.map.banded) return NO_ICE;
  const step = seasonStepTime(time, rules.surface);
  const cached = frozenCache.get(scene);
  if (cached && cached.step === step) return cached.frozen;
  const list = seasonalOf(scene, rules);
  const mask = frozenMask(list, scene.map.biome.length, time, rules.surface);
  let h = 0x811c9dc5;
  let count = 0;
  for (let k = 0; k < mask.length; k++) {
    if (!mask[k]) continue;
    count++;
    h ^= k * 3 + mask[k]!;
    h = Math.imul(h, 0x01000193);
  }
  const key = count ? `${count}:${(h >>> 0).toString(36)}` : '';
  const frozen = cached && cached.frozen.key === key ? cached.frozen : { mask, key };
  frozenCache.set(scene, { step, frozen });
  return frozen;
}

/**
 * El hielo de más del invierno de cada hemisferio, en cuadrados del color de la nieve: solo donde el
 * suelo aún no lo lleva dibujado (`covered`: cuánto se ve ya el suelo de cerca que lo pinta, 0..1).
 */
export function drawSeasons(
  ctx: PixelCtx,
  scene: SurfaceScene,
  f: SceneFrame,
  time: number,
  rules: Rules,
  covered = 0,
): number {
  const { map } = scene;
  if (map.banded || covered >= 1) return 0;
  const now = iceNow(seasonalOf(scene, rules), seasonStepTime(time, rules.surface), rules.surface);
  const snow = colorOf('snow');
  const ice = colorOf('sea_ice');
  const prev = ctx.globalAlpha;
  ctx.globalAlpha = prev * (1 - covered);
  for (const t of now) {
    ctx.fillStyle = t.sea ? ice : snow;
    const y = Math.round(f.y + Math.floor(t.k / map.cols) * f.ch);
    for (const x of columnsOf(t.k, map, f)) {
      ctx.fillRect(Math.round(x), y, Math.ceil(f.cw), Math.ceil(f.ch));
    }
  }
  ctx.globalAlpha = prev;
  return now.length;
}

/** La imagen de nubes de cada planeta (por semilla, planeta y cobertura). */
const clouds = new Map<string, MaskImage>();

/**
 * Las nubes de un planeta como imagen de una tinta: núcleo opaco y borde a media opacidad. Con
 * `sub` > 1, a sub texeles por casilla (cloudMaskFine), para verlas de cerca.
 */
export function cloudImage(
  seed: number,
  planetId: number,
  cover: number,
  rules: Rules,
  size: MapSize = rules.surface,
  sub = 1,
): MaskImage {
  const key = `clouds|${seed}|${planetId}|${cover.toFixed(2)}|${size.cols}x${size.rows}|${sub}`;
  let image = clouds.get(key);
  if (!image) {
    const s = { ...rules.surface, cols: size.cols, rows: size.rows };
    const mask =
      sub > 1 ? cloudMaskFine(seed, planetId, s, cover, sub) : cloudMask(seed, planetId, s, cover);
    const alpha = new Uint8Array(mask.length);
    for (let k = 0; k < mask.length; k++) alpha[k] = mask[k] === 2 ? 255 : mask[k] === 1 ? 128 : 0;
    image = { key, w: s.cols * sub, h: s.rows * sub, alpha };
    // Pocos planetas a la vez: si se llena, se olvida todo.
    if (clouds.size > 16) clouds.clear();
    clouds.set(key, image);
  }
  return image;
}

/**
 * Las nubes que pasan, desplazadas hacia el este con el tiempo. Con un pincel en la mano
 * (`painting`) se ven tenues para que se vea lo que se pinta debajo.
 */
export function drawClouds(
  p: Painter,
  f: SceneFrame,
  seed: number,
  planetId: number,
  cover: number,
  time: number,
  rules: Rules,
  painting = false,
  size: MapSize = rules.surface,
): boolean {
  if (cover <= 0) return false;
  const fine = rules.surface.weather.cloudFine;
  const sub = f.cw >= fine.fromCell ? fine.sub : 1;
  const image = cloudImage(seed, planetId, cover, rules, size, sub);
  const s = { ...rules.surface, cols: size.cols, rows: size.rows };
  const mapW = s.cols * f.cw;
  const shift = ((((cloudOffset(time, s) - f.scroll) % s.cols) + s.cols) % s.cols) * f.cw;
  const alpha = painting ? s.weather.cloudToolAlpha : s.weather.cloudAlpha;
  let drawn = false;
  for (let x = shift - mapW; x < f.width; x += mapW) {
    drawn =
      p.mask(image, Math.round(f.x + x), f.y, mapW, s.rows * f.ch, LIFE_LOOK.cloud, alpha) || drawn;
  }
  return drawn;
}
