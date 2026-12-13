// El suelo de la superficie horneado a un tamaño fijo de casilla (uno de rules.surface.lod.bakeCells)
// por trozos de CHUNK × CHUNK, cada uno en su textura; se coloca escalado al tamaño de la casilla en
// pantalla (zoom continuo, fase 11). Solo se rehornean los trozos con alguna casilla cambiada (firma
// de tileLooks). Cada casilla lleva lo mismo que el suelo de cerca a 48 px, con sus hojas reducidas
// a este tamaño (groundSprites.ts); qué lleva cada tamaño sale de las capas de rules.surface.lod:
// desde `edges` las orillas y la frontera, desde `tiles` el dibujo de los biomas y los objetos.
import { Container, RenderTexture, Sprite, type Renderer } from 'pixi.js';
import type { SurfaceLod } from '../../../rules/config';
import type { TileAtlas } from '../assets/Atlas';
import { CHUNK, chunkGrid, chunkSigs, chunkTiles } from './chunks';
import { addBorder, addGround, addObject } from './groundSprites';
import type { TileLooks } from './tileLooks';

const sigCache = new WeakMap<TileLooks, Uint32Array>();

/** Firma de cada trozo de unos looks (una vez por looks). */
function sigsOf(looks: TileLooks): Uint32Array {
  let s = sigCache.get(looks);
  if (!s) sigCache.set(looks, (s = chunkSigs(looks.sig, looks.cols, looks.rows)));
  return s;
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
  /** Firma con la que se horneó cada trozo. */
  private baked: Uint32Array | null = null;

  constructor(
    readonly px: number,
    private readonly atlas: TileAtlas,
  ) {}

  /**
   * Rehornea lo que cambió: lo que falta y lo que se ve, enseguida; lo que no se ve, como mucho
   * `lod.rebakePerFrame` trozos por fotograma (un salto de las estaciones cambia medio mapa).
   * Devuelve los trozos que tocó.
   */
  update(
    renderer: Renderer,
    looks: TileLooks,
    lod: SurfaceLod,
    visible?: ReadonlySet<number>,
  ): ReadonlySet<number> {
    const sigs = sigsOf(looks);
    if (!this.baked || this.baked.length !== sigs.length) this.baked = new Uint32Array(sigs.length);
    const done = new Set<number>();
    let later = Math.max(0, lod.rebakePerFrame);
    for (let c = 0; c < sigs.length; c++) {
      const has = !!this.textures[c];
      if (has && this.baked[c] === sigs[c]) continue;
      if (has && visible && !visible.has(c)) {
        if (later <= 0) continue;
        later--;
      }
      this.bake(renderer, c, looks, lod);
      this.baked[c] = sigs[c]!;
      done.add(c);
    }
    this.sig = looks.sig;
    return done;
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
    const edges = cell >= lod.layers.edges;
    const biome = cell >= lod.layers.tiles;
    for (const k of chunkTiles(chunk, cols, rows)) {
      const x = ((k % cols) - ci * CHUNK) * cell;
      const y = (Math.floor(k / cols) - cj * CHUNK) * cell;
      addGround(tiles, this.atlas, looks, k, x, y, cell, { biome, edges });
      if (!edges) continue;
      if (biome) addObject(tiles, this.atlas, looks, k, x, y, cell);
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
    this.baked = null;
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
