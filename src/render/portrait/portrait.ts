// Retrato de 32 × 32 de una civilización (deseo del diseñador): un busto hecho con los rasgos de
// su raza (rules/races.ts). `portraitPixels` es puro (rejilla de colores); `drawPortrait` lo copia
// a pantalla desde una caché, a 32 px o a la mitad (16 px) para las listas.
import { makeTraits, raceOf, type Traits } from '../../rules/races';
import type { Civ } from '../../sim/civ';
import { paletteColor } from '../civLayer';
import { placeEyes } from './eyes';
import { FEATURES, HAIR } from './features';
import { PORTRAIT_PX, PixelGrid, shade, type HeadBox } from './grid';
import { headShape } from './heads';

const BACKGROUND = '#141830';
const OUTLINE = '#06060e';

/** Ropa del busto: el primer color de la bandera y el segundo en el cuello. */
export interface Clothes {
  main: string;
  trim: string;
}

/** La rejilla del retrato (de arriba abajo, fila a fila). */
export function portraitPixels(t: Traits, clothes: Clothes): PixelGrid {
  const g = new PixelGrid();
  const shape = headShape(t.head);
  const top = 4 + Math.round((1 - Math.max(0, Math.min(1, t.height))) * 10);
  const bottom = top + shape.h - 1;
  const cx = 16;
  const halfAt = (y: number) => {
    if (y < top || y > bottom) return 0;
    const f = shape.width((y - top + 0.5) / shape.h);
    return Math.max(0, Math.round(shape.w * f));
  };
  const head: HeadBox = {
    cx,
    top,
    bottom,
    halfAt,
    eyeY: top + Math.round(shape.h * shape.eyes),
    skin: t.skin,
  };

  // Hombros con la ropa, y el cuello.
  for (let y = bottom + 2; y < PORTRAIT_PX; y++) {
    const hw = Math.min(12, 5 + (y - bottom - 2) * 3);
    for (let x = -hw; x <= hw; x++)
      g.set(cx + x, y, y === bottom + 2 ? clothes.trim : clothes.main);
  }
  g.rect(cx - 2, bottom, 5, 3, shade(t.skin, 0.2));
  // La cabeza, con sombra en el lado derecho.
  for (let y = top; y <= bottom; y++) {
    const hw = halfAt(y);
    for (let x = -hw; x <= hw; x++)
      g.set(cx + x, y, x >= hw - 1 && hw > 2 ? shade(t.skin, 0.12) : t.skin);
  }
  if (t.hair) HAIR[t.hair]?.(g, head, t.hairColor);
  for (const f of t.features) FEATURES[f]?.(g, head, t.eyeColor);
  placeEyes(g, head, t.eyes, t.eyeShape, t.eyeColor);

  // Contorno oscuro alrededor de la figura y fondo.
  const figure = g.data.slice();
  for (let y = 0; y < g.h; y++) {
    for (let x = 0; x < g.w; x++) {
      if (figure[y * g.w + x]) continue;
      const near = [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ].some(([dx, dy]) => g.inside(x + dx!, y + dy!) && figure[(y + dy!) * g.w + x + dx!]);
      g.set(x, y, near ? OUTLINE : BACKGROUND);
    }
  }
  return g;
}

/** Los rasgos y la ropa de una civilización. */
export function civPortrait(civ: Pick<Civ, 'race' | 'look' | 'flag'>): {
  traits: Traits;
  clothes: Clothes;
} {
  return {
    traits: makeTraits(raceOf(civ.race), civ.look),
    clothes: { main: paletteColor(civ.flag.colors[0]), trim: paletteColor(civ.flag.colors[1]) },
  };
}

type Image = OffscreenCanvas | HTMLCanvasElement;
const cache = new Map<string, Image | null>();
const CACHED = 64;

function imageOf(key: string, grid: () => PixelGrid): Image | null {
  if (cache.has(key)) return cache.get(key)!;
  let img: Image | null = null;
  if (typeof OffscreenCanvas !== 'undefined') img = new OffscreenCanvas(PORTRAIT_PX, PORTRAIT_PX);
  else if (typeof document !== 'undefined') {
    img = document.createElement('canvas');
    img.width = PORTRAIT_PX;
    img.height = PORTRAIT_PX;
  }
  const c = img?.getContext('2d') as CanvasRenderingContext2D | null | undefined;
  if (c) paintGrid(c, grid(), 0, 0, 1);
  else img = null;
  cache.set(key, img);
  while (cache.size > CACHED) cache.delete(cache.keys().next().value as string);
  return img;
}

function paintGrid(
  ctx: CanvasRenderingContext2D,
  g: PixelGrid,
  x: number,
  y: number,
  step: number,
) {
  for (let j = 0; j < g.h; j += step) {
    for (let i = 0; i < g.w; i += step) {
      const c = g.get(i, j);
      if (!c) continue;
      ctx.fillStyle = c;
      ctx.fillRect(x + i / step, y + j / step, 1, 1);
    }
  }
}

/** Dibuja el retrato de la civilización con su esquina en (x, y): 32 px, o 16 con `small`. */
export function drawPortrait(
  ctx: CanvasRenderingContext2D,
  civ: Pick<Civ, 'race' | 'look' | 'flag'>,
  x: number,
  y: number,
  small = false,
): void {
  const key = `${civ.race}|${civ.look}|${civ.flag.colors[0]}|${civ.flag.colors[1]}`;
  const grid = () => {
    const p = civPortrait(civ);
    return portraitPixels(p.traits, p.clothes);
  };
  const size = small ? PORTRAIT_PX / 2 : PORTRAIT_PX;
  const img = imageOf(key, grid);
  if (img) {
    const smooth = ctx.imageSmoothingEnabled;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, x, y, size, size);
    ctx.imageSmoothingEnabled = smooth;
  } else {
    paintGrid(ctx, grid(), x, y, small ? 2 : 1);
  }
}

/** Lo que hace falta para el retrato de una persona de la superficie (fase 11, hito 5). */
export interface PersonFace {
  seed: number;
  skin: string;
  hair: string;
  eyes: string;
  /** Lo que mide (1 = un humano alto): lo que asoma la cabeza. */
  height: number;
}

/**
 * El retrato de una persona: la cabeza y los rasgos de su raza con su semilla, y su piel, su pelo
 * y sus ojos (los del sprite); la ropa, de la bandera de su civilización.
 */
export function drawPersonPortrait(
  ctx: CanvasRenderingContext2D,
  face: PersonFace,
  civ: Pick<Civ, 'race' | 'flag'>,
  x: number,
  y: number,
): void {
  const key = `p|${civ.race}|${face.seed}|${face.skin}|${face.hair}|${face.eyes}|${civ.flag.colors[0]}`;
  const grid = () => {
    const t = makeTraits(raceOf(civ.race), face.seed);
    const traits: Traits = {
      ...t,
      skin: face.skin || t.skin,
      eyeColor: face.eyes || t.eyeColor,
      hair: face.hair ? t.hair : null,
      hairColor: face.hair || t.hairColor,
      height: Math.max(0, Math.min(1, face.height)),
    };
    return portraitPixels(traits, {
      main: paletteColor(civ.flag.colors[0]),
      trim: paletteColor(civ.flag.colors[1]),
    });
  };
  const img = imageOf(key, grid);
  if (img) {
    const smooth = ctx.imageSmoothingEnabled;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, x, y, PORTRAIT_PX, PORTRAIT_PX);
    ctx.imageSmoothingEnabled = smooth;
  } else paintGrid(ctx, grid(), x, y, 1);
}
