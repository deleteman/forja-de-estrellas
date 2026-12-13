// Lo que se hornea en una casilla del suelo, igual a cualquier tamaño (los horneados de lejos de
// BakedChunks.ts y el de cerca a 48 px de DetailChunks.ts): las hojas de art/terreno/ a su tamaño o
// reducidas (Atlas `*Detail(…, px)`). Por casilla: el color del bioma (con relieve y tintes de la
// vida, de tileLooks), su dibujo en sombra y luz, cada pareja de borde que entra (orilla, color y
// dibujo del bioma de lo otro, espuma), el objeto a color (Kenney teñido si aún no tiene dibujo) y
// la frontera.
import { Sprite, Texture, type Container } from 'pixi.js';
import { PALETTE } from '../assets/Palette';
import type { TileAtlas } from '../assets/Atlas';
import { TILESET } from '../assets/Tileset';
import { pairColumns } from './detailLooks';
import { objectRect } from './detailProps';
import { lightenColor, shadeColor } from './Shading';
import type { TileLooks } from './tileLooks';

/** Un sprite de `cell` × `cell` en (x, y) con su tinte. */
function put(into: Container, tex: Texture, x: number, y: number, cell: number, tint: number): void {
  const s = new Sprite(tex);
  s.position.set(x, y);
  s.setSize(cell, cell);
  s.tint = tint;
  s.roundPixels = true;
  into.addChild(s);
}

/**
 * El suelo de una casilla en (x, y) a `cell` px: su color y, con `biome`, el dibujo de su bioma; con
 * `edges`, las parejas que entran (y con `biome`, el dibujo de lo que entra).
 */
export function addGround(
  into: Container,
  atlas: TileAtlas,
  looks: TileLooks,
  k: number,
  x: number,
  y: number,
  cell: number,
  opts: { biome: boolean; edges: boolean },
): void {
  const fill = looks.fill[k]!;
  put(into, Texture.WHITE, x, y, cell, fill);
  const def = TILESET.detail;
  const v = looks.detail.variant[k]!;
  if (opts.biome) {
    const b = looks.biome[k]!;
    put(into, atlas.biomeDetail(b, v, 0, cell), x, y, cell, shadeColor(fill, def.dark));
    put(into, atlas.biomeDetail(b, v, 1, cell), x, y, cell, lightenColor(fill, def.light));
  }
  if (!opts.edges) return;
  const P = def.pairs.length;
  const foam = PALETTE.color('water.foam');
  const { pairs, pairTint } = looks.detail;
  def.pairs.forEach((pair, p) => {
    const value = pairs[k * P + p]!;
    if (!value) return;
    const tint = pairTint[k * P + p]!;
    const rim = shadeColor(pair.rim === 'own' ? fill : tint, pair.rimShade);
    for (const col of pairColumns(value)) {
      put(into, atlas.edgeDetail(pair.row, col, true, cell), x, y, cell, rim);
      put(into, atlas.edgeDetail(pair.row, col, false, cell), x, y, cell, tint);
      if (opts.biome) {
        const dark = shadeColor(tint, def.dark);
        const light = lightenColor(tint, def.light);
        put(into, atlas.clippedDetail(p, v, 0, col, cell), x, y, cell, dark);
        put(into, atlas.clippedDetail(p, v, 1, col, cell), x, y, cell, light);
      }
      if (pair.foam) put(into, atlas.edgeDetail(def.foamRow, col, false, cell), x, y, cell, foam);
    }
  });
}

/**
 * El objeto de la casilla con su dibujo a color (detailProps.ts), a su tamaño o reducido, sin
 * teñir ni girar, con la base abajo; si aún no tiene dibujo, el tile de Kenney teñido. Nada si la
 * casilla no lleva objeto.
 */
export function addObject(
  into: Container,
  atlas: TileAtlas,
  looks: TileLooks,
  k: number,
  x: number,
  y: number,
  cell: number,
): void {
  const p = looks.prop[k]!;
  if (p < 0) return;
  const name = looks.props[p]!;
  const full = atlas.objectDetail(name);
  const tex = full && atlas.objectDetail(name, cell);
  if (!full || !tex) {
    addProp(into, atlas, looks, k, x, y, cell);
    return;
  }
  const r = objectRect(full.width, full.height, atlas.detailTile, x, y, cell);
  const s = new Sprite(tex);
  s.position.set(r.x, r.y);
  s.setSize(tex.width, tex.height);
  into.addChild(s);
}

/** El tile de Kenney de lo que va encima de una casilla (camino, ciudad), en (x, y) a `cell` px. */
export function addProp(
  into: Container,
  atlas: TileAtlas,
  looks: TileLooks,
  k: number,
  x: number,
  y: number,
  cell: number,
): void {
  const p = looks.prop[k]!;
  if (p < 0) return;
  const tex = atlas.tile(looks.props[p]!, cell);
  if (!tex) return;
  const s = new Sprite(tex);
  s.anchor.set(0.5);
  s.position.set(x + cell / 2, y + cell / 2);
  s.setSize(cell, cell);
  s.rotation = (looks.propRot[k]! * Math.PI) / 2;
  s.tint = looks.propTint[k]!;
  s.roundPixels = true;
  into.addChild(s);
}

/** La frontera de 1 px de una casilla, en los lados donde cambia el dueño. */
export function addBorder(
  into: Container,
  looks: TileLooks,
  k: number,
  x: number,
  y: number,
  cell: number,
): void {
  const b = looks.border[k]!;
  if (!b) return;
  const tint = looks.borderTint[k]!;
  const line = (lx: number, ly: number, w: number, h: number) => {
    const s = new Sprite(Texture.WHITE);
    s.position.set(lx, ly);
    s.setSize(w, h);
    s.tint = tint;
    s.roundPixels = true;
    into.addChild(s);
  };
  if (b & 1) line(x, y, cell, 1);
  if (b & 2) line(x + cell - 1, y, 1, cell);
  if (b & 4) line(x, y + cell - 1, cell, 1);
  if (b & 8) line(x, y, 1, cell);
}
