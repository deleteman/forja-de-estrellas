// Dibuja el tiempo de la superficie (rules/weather.ts): el hielo que el invierno añade a los
// casquetes y las nubes que pasan. Las nubes se pintan una vez por planeta en un lienzo aparte del
// tamaño de la rejilla y cada fotograma solo se desplazan (dos o tres drawImage); en Node no hay
// lienzo y no se dibujan. Solo dibuja.
import type { Rules } from '../rules/config';
import { SURFACE } from '../rules/surface';
import { LIFE_LOOK } from '../rules/surfaceLife';
import { cloudMask, cloudOffset, iceNow, seasonalIce, type SeasonalIce } from '../rules/weather';
import { columnsOf, type SceneFrame, type SurfaceScene } from './surfaceScene';

const iceCache = new WeakMap<SurfaceScene, SeasonalIce[]>();

const colorOf = (id: string) => SURFACE.biomes.find((b) => b.id === id)?.color ?? '#ffffff';

/** El hielo de más del invierno de cada hemisferio, encima del mapa. */
export function drawSeasons(
  ctx: CanvasRenderingContext2D,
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

type CloudCanvas = OffscreenCanvas | HTMLCanvasElement;

/** Lienzo de nubes de cada planeta (por semilla, planeta y cobertura). */
const clouds = new Map<string, CloudCanvas | null>();

function offscreen(w: number, h: number): CloudCanvas | null {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  if (typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }
  return null;
}

function cloudCanvas(
  seed: number,
  planetId: number,
  cover: number,
  rules: Rules,
): CloudCanvas | null {
  const key = `${seed}|${planetId}|${cover.toFixed(2)}`;
  if (clouds.has(key)) return clouds.get(key)!;
  const s = rules.surface;
  const canvas = offscreen(s.cols, s.rows);
  const g = canvas?.getContext('2d') as CanvasRenderingContext2D | null | undefined;
  if (canvas && g) {
    // El núcleo opaco y el borde a media opacidad: nubes con volumen, no manchas planas.
    const mask = cloudMask(seed, planetId, s, cover);
    g.fillStyle = LIFE_LOOK.cloud;
    for (const [level, alpha] of [
      [1, 0.5],
      [2, 1],
    ] as const) {
      g.globalAlpha = alpha;
      for (let k = 0; k < mask.length; k++) {
        if (mask[k] === level) g.fillRect(k % s.cols, Math.floor(k / s.cols), 1, 1);
      }
    }
    g.globalAlpha = 1;
  }
  // Pocos planetas a la vez: si se llena, se olvida todo.
  if (clouds.size > 16) clouds.clear();
  clouds.set(key, canvas && g ? canvas : null);
  return clouds.get(key)!;
}

/**
 * Las nubes que pasan, desplazadas hacia el este con el tiempo. Con un pincel en la mano
 * (`painting`) se ven tenues para que se vea lo que se pinta debajo.
 */
export function drawClouds(
  ctx: CanvasRenderingContext2D,
  f: SceneFrame,
  seed: number,
  planetId: number,
  cover: number,
  time: number,
  rules: Rules,
  painting = false,
): boolean {
  if (cover <= 0) return false;
  const canvas = cloudCanvas(seed, planetId, cover, rules);
  if (!canvas) return false;
  const s = rules.surface;
  const mapW = s.cols * f.cw;
  const shift = ((((cloudOffset(time, s) - f.scroll) % s.cols) + s.cols) % s.cols) * f.cw;
  const prev = ctx.globalAlpha;
  ctx.globalAlpha = painting ? s.weather.cloudToolAlpha : s.weather.cloudAlpha;
  for (let x = shift - mapW; x < f.width; x += mapW) {
    ctx.drawImage(canvas as CanvasImageSource, Math.round(f.x + x), f.y, mapW, s.rows * f.ch);
  }
  ctx.globalAlpha = prev;
  return true;
}
