// Dibuja el tiempo de la superficie (rules/weather.ts): el hielo que el invierno añade a los
// casquetes y las nubes que pasan. Las nubes son una imagen de una tinta por planeta, del tamaño de
// la rejilla, y cada fotograma solo se desplazan (dos o tres copias); el Painter la guarda en caché
// (en Node no hay lienzo y no se dibujan). Solo dibuja.
import type { Rules } from '../rules/config';
import { SURFACE } from '../rules/surface';
import { LIFE_LOOK } from '../rules/surfaceLife';
import { cloudMask, cloudMaskFine, cloudOffset, iceNow, seasonalIce, type SeasonalIce } from '../rules/weather';
import type { MaskImage, Painter, PixelCtx } from './painter';
import { columnsOf, type SceneFrame, type SurfaceScene } from './surfaceScene';

/** Tamaño del mapa (el de un planeta o el de una luna). */
type MapSize = { cols: number; rows: number };

const iceCache = new WeakMap<SurfaceScene, SeasonalIce[]>();

const colorOf = (id: string) => SURFACE.biomes.find((b) => b.id === id)?.color ?? '#ffffff';

/** El hielo de más del invierno de cada hemisferio, encima del mapa. */
export function drawSeasons(
  ctx: PixelCtx,
  scene: SurfaceScene,
  f: SceneFrame,
  time: number,
  rules: Rules,
): number {
  const { map } = scene;
  if (map.banded) return 0;
  let list = iceCache.get(scene);
  if (!list) iceCache.set(scene, (list = seasonalIce(map, rules.surface)));
  const now = iceNow(list, time, rules.surface);
  const snow = colorOf('snow');
  const ice = colorOf('sea_ice');
  for (const t of now) {
    ctx.fillStyle = t.sea ? ice : snow;
    const y = Math.round(f.y + Math.floor(t.k / map.cols) * f.ch);
    for (const x of columnsOf(t.k, map, f)) {
      ctx.fillRect(Math.round(x), y, Math.ceil(f.cw), Math.ceil(f.ch));
    }
  }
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
