// El suelo de cerca a 48 px en el Canvas (paso 5 de docs/fases/fase-11-suelo48.md): un trozo de
// DetailChunks compuesto en píxeles con las mismas hojas y en el mismo orden que Pixi lo hace con
// sprites: por casilla el color del bioma, su dibujo en sombra y luz, cada pareja de borde que entra
// (orilla, color de la vecina, su dibujo recortado y espuma) y las olas del agua (un fotograma: en el
// Canvas no se mueven); encima el suelo de los pueblos (recortado por la costa), los objetos a color
// y la frontera. Lo que aún no tiene dibujo (caminos, iconos de ciudad) lo pinta la capa de encima,
// como siempre en el Canvas. Puro: sin DOM.
import { PALETTE } from '../pixi/assets/Palette';
import { clipRow, waveRow, type Rgba } from '../pixi/assets/detailSheets';
import { TILESET } from '../pixi/assets/Tileset';
import { pairColumns } from '../pixi/surface/detailLooks';
import { detailCells } from '../pixi/surface/detailPlan';
import { propSpot } from '../pixi/surface/detailProps';
import {
  bakeTownChunk,
  chunkArea,
  cutTownCoast,
  type ChunkTowns,
} from '../pixi/surface/detailTowns';
import { lightenColor, shadeColor } from '../pixi/surface/Shading';
import type { TileLooks } from '../pixi/surface/tileLooks';
import type { DetailPixels } from '../surface/detailPixels';

/**
 * Pone encima de `out`, en (dx, dy), el rectángulo (sx, sy, w, h) de `src` con su alfa. Con `tint`
 * (0xrrggbb) el color de la hoja se multiplica por él, como el tinte de un sprite de Pixi.
 */
export function stamp(
  out: Rgba,
  dx: number,
  dy: number,
  src: Rgba,
  sx: number,
  sy: number,
  w: number,
  h: number,
  tint: number | null = null,
): void {
  const tr = tint === null ? 255 : (tint >> 16) & 0xff;
  const tg = tint === null ? 255 : (tint >> 8) & 0xff;
  const tb = tint === null ? 255 : tint & 0xff;
  const o = out.rgba;
  const s = src.rgba;
  for (let y = 0; y < h; y++) {
    const oy = dy + y;
    if (oy < 0 || oy >= out.height) continue;
    for (let x = 0; x < w; x++) {
      const ox = dx + x;
      if (ox < 0 || ox >= out.width) continue;
      const si = ((sy + y) * src.width + sx + x) * 4;
      const a = s[si + 3]! / 255;
      if (a === 0) continue;
      const oi = (oy * out.width + ox) * 4;
      const keep = 1 - a;
      o[oi] = o[oi]! * keep + ((s[si]! * tr) / 255) * a;
      o[oi + 1] = o[oi + 1]! * keep + ((s[si + 1]! * tg) / 255) * a;
      o[oi + 2] = o[oi + 2]! * keep + ((s[si + 2]! * tb) / 255) * a;
      o[oi + 3] = 255 * (a + (o[oi + 3]! / 255) * keep);
    }
  }
}

/** Un rectángulo de color liso y opaco. */
function fillRect(out: Rgba, x: number, y: number, w: number, h: number, color: number): void {
  const r = (color >> 16) & 0xff;
  const g = (color >> 8) & 0xff;
  const b = color & 0xff;
  for (let j = Math.max(0, y); j < Math.min(out.height, y + h); j++) {
    for (let i = Math.max(0, x); i < Math.min(out.width, x + w); i++) {
      const o = (j * out.width + i) * 4;
      out.rgba[o] = r;
      out.rgba[o + 1] = g;
      out.rgba[o + 2] = b;
      out.rgba[o + 3] = 255;
    }
  }
}

/** Los pueblos del trozo y los nombres de las etapas (null: sin pueblos). */
export interface ComposeTowns {
  ct: ChunkTowns;
  stageIds: readonly string[];
}

/** El trozo `chunk` (de `size` casillas de lado) del suelo a 48 px, como imagen RGBA. */
export function composeDetailChunk(
  px: DetailPixels,
  looks: TileLooks,
  chunk: number,
  size: number,
  towns: ComposeTowns | null,
): Rgba {
  const t = px.tile;
  const { cols, rows } = looks;
  const area = chunkArea(chunk, cols, rows, size);
  const width = area.w * t;
  const height = area.h * t;
  const out: Rgba = { rgba: new Uint8ClampedArray(width * height * 4), width, height };
  const def = TILESET.detail;
  const P = def.pairs.length;
  const V = def.variants;
  const F = def.waterFrames;
  const foam = PALETTE.color('water.foam');
  const waterLight = PALETTE.color(def.waterLight);
  const { variant, pairs, pairTint } = looks.detail;
  const cells = detailCells(chunk, cols, rows, size);
  const at = (k: number) => ({
    x: ((k % cols) - area.i0) * t,
    y: (Math.floor(k / cols) - area.j0) * t,
  });
  for (const k of cells) {
    const { x, y } = at(k);
    const fill = looks.fill[k]!;
    const v = variant[k]!;
    const b = looks.biome[k]!;
    fillRect(out, x, y, t, t, fill);
    stamp(out, x, y, px.biomes, v * 2 * t, b * t, t, t, shadeColor(fill, def.dark));
    stamp(out, x, y, px.biomes, (v * 2 + 1) * t, b * t, t, t, lightenColor(fill, def.light));
    def.pairs.forEach((pair, p) => {
      const value = pairs[k * P + p]!;
      if (!value) return;
      const tint = pairTint[k * P + p]!;
      const rim = shadeColor(pair.rim === 'own' ? fill : tint, pair.rimShade);
      for (const col of pairColumns(value)) {
        stamp(out, x, y, px.rims, col * t, pair.row * t, t, t, rim);
        stamp(out, x, y, px.edges, col * t, pair.row * t, t, t, tint);
        const shade = clipRow(p, v, 0, V) * t;
        const light = clipRow(p, v, 1, V) * t;
        stamp(out, x, y, px.clipped, col * t, shade, t, t, shadeColor(tint, def.dark));
        stamp(out, x, y, px.clipped, col * t, light, t, t, lightenColor(tint, def.light));
        if (pair.foam) stamp(out, x, y, px.edges, col * t, def.foamRow * t, t, t, foam);
        if (pair.waves) {
          const sea = shadeColor(tint, def.waterShade);
          stamp(out, x, y, px.waves, col * t, waveRow(p, 0, 0, F) * t, t, t, sea);
          stamp(out, x, y, px.waves, col * t, waveRow(p, 0, 1, F) * t, t, t, waterLight);
        }
      }
    });
    if (looks.water[k]) {
      stamp(out, x, y, px.water, 0, 0, t, t, shadeColor(fill, def.waterShade));
      stamp(out, x, y, px.water, t, 0, t, t, waterLight);
    }
  }
  const town =
    towns &&
    bakeTownChunk(towns.ct, px.town, area, cols, towns.stageIds, (hex) => PALETTE.snap(hex));
  if (town) {
    cutTownCoast(town, towns.ct, looks.detail, chunk, cols, rows, size, px.edges, px.rims, t);
    stamp(out, 0, 0, town, 0, 0, town.width, town.height);
  }
  for (const k of cells) {
    const { x, y } = at(k);
    const p = looks.prop[k]!;
    const img = p >= 0 && !towns?.ct.cells.has(k) ? px.objects.get(looks.props[p]!) : undefined;
    if (img) {
      const s = propSpot(img.width, img.height, t);
      stamp(out, x + s.x, y + s.y, img, 0, 0, img.width, img.height);
    }
    border(out, looks, k, x, y, t);
  }
  return out;
}

/** La frontera de la casilla: 1 texel por cada lado marcado (como addBorder de Pixi). */
function border(out: Rgba, looks: TileLooks, k: number, x: number, y: number, t: number): void {
  const b = looks.border[k]!;
  if (!b) return;
  const tint = looks.borderTint[k]!;
  if (b & 1) fillRect(out, x, y, t, 1, tint);
  if (b & 2) fillRect(out, x + t - 1, y, 1, t, tint);
  if (b & 4) fillRect(out, x, y + t - 1, t, 1, tint);
  if (b & 8) fillRect(out, x, y, 1, t, tint);
}
