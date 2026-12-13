// El suelo de la superficie horneado a un tamaño fijo de casilla (uno de rules.surface.lod.bakeCells)
// por trozos de CHUNK × CHUNK, cada uno en su textura; se coloca escalado al tamaño de la casilla en
// pantalla (zoom continuo, fase 11). Solo se rehornean los trozos con alguna casilla cambiada (firma
// de tileLooks). Qué lleva cada tamaño (bordes, tiles) sale de las capas de rules.surface.lod.
import { Container, RenderTexture, Sprite, Texture, type Renderer } from 'pixi.js';
import type { SurfaceLod } from '../../../rules/config';
import { PALETTE } from '../assets/Palette';
import type { TileAtlas } from '../assets/Atlas';
import { CHUNK, chunkGrid, chunkTiles, dirtyChunks } from './chunks';
import { EDGE_FOAM, type TileLooks } from './tileLooks';

/** Lo que va encima del suelo de una casilla (árbol, ciudad, camino), en (x, y) a `cell` px. */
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

/** Dónde se colocan los trozos en este fotograma. */
export interface ChunkPlace {
  cell: number;
  top: number;
  scroll: number;
  viewW: number;
}

export class BakedChunks {
  readonly layer = new Container();
  textures: RenderTexture[] = [];
  sig: Uint32Array | null = null;

  constructor(
    readonly px: number,
    private readonly atlas: TileAtlas,
  ) {}

  /** Rehornea lo que cambió desde la última vez; devuelve los trozos que tocó. */
  update(renderer: Renderer, looks: TileLooks, lod: SurfaceLod): ReadonlySet<number> {
    const dirty = dirtyChunks(this.sig, looks.sig, looks.cols, looks.rows);
    for (const c of dirty) this.bake(renderer, c, looks, lod);
    this.sig = looks.sig;
    return dirty;
  }

  private bake(renderer: Renderer, chunk: number, looks: TileLooks, lod: SurfaceLod): void {
    const cell = this.px;
    const { cols, rows } = looks;
    const { across } = chunkGrid(cols, rows);
    const ci = chunk % across;
    const cj = Math.floor(chunk / across);
    const w = Math.min(CHUNK, cols - ci * CHUNK) * cell;
    const h = Math.min(CHUNK, rows - cj * CHUNK) * cell;
    let rt = this.textures[chunk];
    if (!rt) {
      rt = RenderTexture.create({ width: w, height: h, scaleMode: 'nearest' });
      this.textures[chunk] = rt;
    }
    const tiles = new Container();
    const withEdges = cell >= lod.layers.edges;
    const withProps = cell >= lod.layers.tiles;
    const add = (tex: Texture, x: number, y: number, tint: number, sw = cell, sh = cell) => {
      const s = new Sprite(tex);
      s.position.set(x, y);
      s.setSize(sw, sh);
      s.tint = tint;
      s.roundPixels = true;
      tiles.addChild(s);
    };
    for (const k of chunkTiles(chunk, cols, rows)) {
      const x = ((k % cols) - ci * CHUNK) * cell;
      const y = (Math.floor(k / cols) - cj * CHUNK) * cell;
      add(Texture.WHITE, x, y, looks.fill[k]!);
      if (!withEdges) continue;
      if (looks.edgeRow[k]! >= 0 && looks.edge[k]) {
        add(this.atlas.edge(looks.edgeRow[k]!, looks.edge[k]!, cell), x, y, looks.edgeTint[k]!);
      }
      if (looks.foam[k])
        add(this.atlas.edge(EDGE_FOAM, looks.foam[k]!, cell), x, y, PALETTE.color('water.foam'));
      if (withProps) addProp(tiles, this.atlas, looks, k, x, y, cell);
      addBorder(tiles, looks, k, x, y, cell);
    }
    renderer.render({ container: tiles, target: rt, clear: true });
    tiles.destroy({ children: true });
  }

  /** Coloca sus trozos en su capa. */
  place(d: ChunkPlace, cols: number, rows: number): void {
    placeChunks(this.layer, this.textures, d, cols, rows);
  }

  destroy(): void {
    for (const t of this.textures) t?.destroy(true);
    this.textures = [];
    this.sig = null;
    this.layer.removeFromParent();
    this.layer.destroy({ children: true });
  }
}

/**
 * Coloca trozos (repetidos a lo ancho) según el giro, el desplazamiento vertical y el tamaño de la
 * casilla. Cada borde se redondea una sola vez, así dos trozos vecinos se tocan sin rendija aunque
 * la casilla tenga decimales.
 */
export function placeChunks(
  layer: Container,
  textures: readonly (RenderTexture | undefined)[],
  d: ChunkPlace,
  cols: number,
  rows: number,
): void {
  const { across, down } = chunkGrid(cols, rows);
  const mapW = cols * d.cell;
  const x0 = -(((d.scroll % cols) + cols) % cols) * d.cell;
  const copies = Math.ceil((d.viewW - x0) / mapW);
  const needed = across * down * copies;
  const sprites = layer.children as Sprite[];
  while (sprites.length < needed) layer.addChild(new Sprite());
  const edgeX = (copy: number, ci: number) =>
    Math.round(x0 + copy * mapW + Math.min(cols, ci * CHUNK) * d.cell);
  const edgeY = (cj: number) => Math.round(d.top + Math.min(rows, cj * CHUNK) * d.cell);
  let i = 0;
  for (let copy = 0; copy < copies; copy++) {
    for (let c = 0; c < across * down; c++) {
      const s = sprites[i++]!;
      const rt = textures[c];
      s.visible = !!rt;
      if (!rt) continue;
      if (s.texture !== rt) s.texture = rt;
      const ci = c % across;
      const cj = Math.floor(c / across);
      const x = edgeX(copy, ci);
      const y = edgeY(cj);
      s.position.set(x, y);
      s.setSize(edgeX(copy, ci + 1) - x, edgeY(cj + 1) - y);
    }
  }
  for (; i < sprites.length; i++) sprites[i]!.visible = false;
}
