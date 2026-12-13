// Suelo a 48 px en el Canvas (paso 5 de docs/fases/fase-11-suelo48.md): el trozo se compone en
// píxeles con las mismas hojas que Pixi (canvas/detailCompose.ts): tinte como el de un sprite,
// casillas del color de su bioma con su dibujo, objetos a color sin teñir y frontera.
import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import { rules } from '../src/rules/config';
import { COMPOSITION_LENGTH } from '../src/rules/groups';
import { SURFACE } from '../src/rules/surface';
import { composeDetailChunk, stamp } from '../src/render/canvas/detailCompose';
import { PALETTE } from '../src/render/pixi/assets/Palette';
import { TILESET } from '../src/render/pixi/assets/Tileset';
import { clipSheet, clipWaves, type Rgba } from '../src/render/pixi/assets/detailSheets';
import { detailCells } from '../src/render/pixi/surface/detailPlan';
import { propSpot } from '../src/render/pixi/surface/detailProps';
import { chunkArea } from '../src/render/pixi/surface/detailTowns';
import { lightenColor, shadeColor } from '../src/render/pixi/surface/Shading';
import { tileLooks } from '../src/render/pixi/surface/tileLooks';
import type { DetailPixels } from '../src/render/surface/detailPixels';
import { sceneOf } from '../src/render/surfaceScene';
import { formPlanets } from '../src/sim/planets';
import { withWater } from '../src/sim/surfaceEdit';
import { addStar, createWorld, drainEvents } from '../src/sim/world';

const { PNG } = createRequire(import.meta.url)('pngjs') as {
  PNG: { sync: { read(b: Buffer): { width: number; height: number; data: Buffer } } };
};
const ART = new URL('../art/terreno/', import.meta.url);
const png = (f: string): Rgba => {
  const im = PNG.sync.read(readFileSync(new URL(f, ART)));
  return { rgba: new Uint8ClampedArray(im.data), width: im.width, height: im.height };
};

const TILE = TILESET.atlas.biomes48!.tile;
const ids = SURFACE.biomes.map((b) => b.id);
const biomes = png('biomas.png');
const edges = png('bordes.png');
const water = png('agua.png');
const PX: DetailPixels = {
  tile: TILE,
  biomes,
  edges,
  rims: png('bordes-orilla.png'),
  water,
  clipped: clipSheet(edges, biomes, TILESET.detail, (id) => ids.indexOf(id), TILE),
  waves: clipWaves(edges, water, TILESET.detail, TILE),
  objects: new Map(
    readdirSync(new URL('objetos/', ART))
      .filter((f) => f.endsWith('.png'))
      .map((f) => [f.slice(0, -4), png(`objetos/${f}`)]),
  ),
  town: {
    floors: png('pueblo/suelos.png'),
    streets: png('pueblo/calles.png'),
    edges: png('pueblo/bordes.png'),
    plaza: png('pueblo/plaza.png'),
    fire: png('pueblo/fogata.png'),
    shadows: png('pueblo/sombras.png'),
  },
};

const rgbAt = (img: Rgba, x: number, y: number) => {
  const i = (y * img.width + x) * 4;
  return (img.rgba[i]! << 16) | (img.rgba[i + 1]! << 8) | img.rgba[i + 2]!;
};
const alphaAt = (img: Rgba, x: number, y: number) => img.rgba[(y * img.width + x) * 4 + 3]!;

function blank(w: number, h: number, rgb = 0, a = 0): Rgba {
  const out: Rgba = { rgba: new Uint8ClampedArray(w * h * 4), width: w, height: h };
  for (let i = 0; i < w * h; i++) {
    out.rgba.set([(rgb >> 16) & 255, (rgb >> 8) & 255, rgb & 255, a], i * 4);
  }
  return out;
}

describe('stamp: como un sprite de Pixi', () => {
  it('una máscara blanca con tinte deja el color del tinte, y lo transparente no toca nada', () => {
    const mask = blank(2, 1);
    mask.rgba.set([255, 255, 255, 255], 0);
    const out = blank(2, 1, 0x102030, 255);
    stamp(out, 0, 0, mask, 0, 0, 2, 1, 0x80c040);
    expect(rgbAt(out, 0, 0)).toBe(0x80c040);
    expect(rgbAt(out, 1, 0)).toBe(0x102030);
  });

  it('sin tinte copia el color; con medio alfa mezcla a medias; lo que sale fuera se recorta', () => {
    const src = blank(2, 2, 0xffffff, 128);
    const out = blank(1, 1, 0x000000, 255);
    stamp(out, -1, -1, src, 0, 0, 2, 2);
    expect(rgbAt(out, 0, 0) >> 16).toBeCloseTo(128, -1);
    expect(alphaAt(out, 0, 0)).toBe(255);
  });
});

describe('el trozo a 48 px compuesto en el Canvas', () => {
  const world = createWorld(rules, 9);
  const composition = new Array<number>(COMPOSITION_LENGTH).fill(0);
  composition[0] = 70;
  const star = addStar(world, { mass: 1, x: 40, y: 30, composition }, rules);
  const p = formPlanets(world, rules, star, 1)[0]!;
  p.cls = 'rocky';
  p.distance = 1;
  p.heat = 0;
  p.bars = withWater({ iron: 0.1, rock: 0.4, water: 0, gases: 0.2, carbon: 0.02 }, 0.14);
  drainEvents(world);
  const scene = sceneOf(world, rules, p)!;
  const looks = tileLooks({
    scene,
    seed: world.mapSeed,
    planetId: p.id,
    tileset: TILESET,
    palette: PALETTE,
    surface: rules.surface,
  });
  const { cols, rows } = looks;
  const size = rules.surface.lod.detail.chunk;
  const P = TILESET.detail.pairs.length;
  const across = Math.ceil(cols / size);
  const chunks = Array.from({ length: across * Math.ceil(rows / size) }, (_, c) => c);
  const chunkOf = (k: number) =>
    Math.floor(Math.floor(k / cols) / size) * across + Math.floor((k % cols) / size);
  const cache = new Map<number, Rgba>();
  const image = (c: number) => {
    let img = cache.get(c);
    if (!img) cache.set(c, (img = composeDetailChunk(PX, looks, c, size, null)));
    return img;
  };
  const origin = (k: number) => {
    const a = chunkArea(chunkOf(k), cols, rows, size);
    return { x: ((k % cols) - a.i0) * TILE, y: (Math.floor(k / cols) - a.j0) * TILE };
  };

  it('mide su número de casillas × 48 y es opaco entero', () => {
    const c = chunks[chunks.length - 1]!;
    const img = image(c);
    const a = chunkArea(c, cols, rows, size);
    expect(img.width).toBe(a.w * TILE);
    expect(img.height).toBe(a.h * TILE);
    for (let i = 3; i < img.rgba.length; i += 4 * 97) expect(img.rgba[i]).toBe(255);
  });

  it('una casilla sin bordes ni agua ni objeto es su color con su dibujo en sombra y luz', () => {
    const plain = [...looks.fill.keys()].filter(
      (k) =>
        !looks.water[k] &&
        looks.prop[k]! < 0 &&
        !looks.border[k] &&
        looks.detail.pairs.subarray(k * P, k * P + P).every((v) => !v),
    );
    expect(plain.length).toBeGreaterThan(5);
    for (const k of plain.slice(0, 6)) {
      const fill = looks.fill[k]!;
      const allowed = new Set([
        fill,
        shadeColor(fill, TILESET.detail.dark),
        lightenColor(fill, TILESET.detail.light),
      ]);
      const img = image(chunkOf(k));
      const { x, y } = origin(k);
      const seen = new Set<number>();
      for (let j = 0; j < TILE; j++)
        for (let i = 0; i < TILE; i++) seen.add(rgbAt(img, x + i, y + j));
      // El dibujo del bioma tiene forma: el color de base y al menos otro de sus tonos.
      expect(seen.has(fill)).toBe(true);
      expect(seen.size).toBeGreaterThan(1);
      for (const c of seen) expect(allowed.has(c)).toBe(true);
    }
  });

  it('el objeto va a color, sin teñir, en el mismo sitio que en Pixi (propSpot)', () => {
    const k = [...looks.prop.keys()].find(
      (j) =>
        looks.prop[j]! >= 0 && PX.objects.has(looks.props[looks.prop[j]!]!) && !looks.border[j],
    );
    expect(k).toBeDefined();
    const obj = PX.objects.get(looks.props[looks.prop[k!]!]!)!;
    const at = propSpot(obj.width, obj.height, TILE);
    const img = image(chunkOf(k!));
    const { x, y } = origin(k!);
    let same = 0;
    let solid = 0;
    for (let j = 0; j < obj.height; j++) {
      for (let i = 0; i < obj.width; i++) {
        if (alphaAt(obj, i, j) < 255) continue;
        solid++;
        if (rgbAt(img, x + at.x + i, y + at.y + j) === rgbAt(obj, i, j)) same++;
      }
    }
    expect(solid).toBeGreaterThan(0);
    expect(same).toBe(solid);
  });

  it('el agua lleva sus olas (sombra y luz) encima del color del mar', () => {
    const k = [...looks.water.keys()].find((j) => looks.water[j] && !looks.border[j])!;
    const img = image(chunkOf(k));
    const { x, y } = origin(k);
    const seen = new Set<number>();
    for (let j = 0; j < TILE; j++)
      for (let i = 0; i < TILE; i++) seen.add(rgbAt(img, x + i, y + j));
    expect(seen.has(PALETTE.color(TILESET.detail.waterLight))).toBe(true);
    expect(seen.has(shadeColor(looks.fill[k]!, TILESET.detail.waterShade))).toBe(true);
  });

  it('cada trozo cubre justo sus casillas (ninguna queda sin pintar)', () => {
    for (const c of chunks.slice(0, 4)) {
      expect(image(c).width * image(c).height).toBe(
        detailCells(c, cols, rows, size).length * TILE * TILE,
      );
    }
  });
});
