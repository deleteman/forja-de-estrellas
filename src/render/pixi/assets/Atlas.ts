// Las hojas de tiles de la superficie en Pixi: la de Kenney (art/kenney-1bit), recortada según
// data/tileset.json y con copias a la mitad y a un cuarto (reduceTiles.ts), que solo queda para lo
// que aún no tiene dibujo (caminos, iconos de ciudad); y las del suelo a 48 px (art/terreno/), a su
// tamaño y reducidas a cada horneado de lejos (reduceDetail.ts): un solo dibujo a varios tamaños.
// Todo sin suavizado.
import { Rectangle, Texture, type TextureSource } from 'pixi.js';
import kenneyUrl from '../../../../art/kenney-1bit/tilesheet.png?url';
import { rules } from '../../../rules/config';
import { loadDetailPixels, type DetailPixels } from '../../surface/detailPixels';
import type { TownSheets } from '../../surface/townFloor';
import { EDGE_COLUMNS, clipRow, waveRow, type Rgba } from './detailSheets';
import { DETAIL_SHARE, lineShare, reduceColor, reduceFactor, reduceMask } from './reduceDetail';
import { REDUCE_FACTORS, REDUCE_MIN_ON, reduceSheet } from './reduceTiles';
import { TILESET, cellRect, nameCell, type AtlasDef } from './Tileset';

/** Una versión de una hoja: su textura y cómo se recorta. */
interface SheetSize {
  source: TextureSource;
  atlas: AtlasDef;
}

/** Una hoja a su tamaño y reducida, de la más pequeña a la más grande. */
type Sheet = SheetSize[];

function nearest(source: TextureSource): TextureSource {
  source.scaleMode = 'nearest';
  return source;
}

/** Una hoja RGBA hecha por código como textura. */
function sourceOf(rgba: Uint8ClampedArray, w: number, h: number): TextureSource {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext('2d')!;
  const data = g.createImageData(w, h);
  data.data.set(rgba);
  g.putImageData(data, 0, 0);
  return nearest(Texture.from(canvas).source);
}

/** Las hojas del suelo de art/terreno/ a un tamaño de casilla (48 o reducidas). */
interface DetailSize {
  tile: number;
  biomes: TextureSource;
  edges: TextureSource;
  /** bordes.png reducida como lo fino: de ella sale la espuma, que es una línea. */
  foam: TextureSource;
  rims: TextureSource;
  water: TextureSource;
  clipped: TextureSource;
  waves: TextureSource;
  /** Objetos a color por nombre. */
  objects: Map<string, Texture>;
}

/** El suelo a 48 px y lo que se guarda en memoria (pueblos y recorte de la costa). */
interface DetailSheets {
  tile: number;
  /** De la casilla más pequeña a la más grande (la última, la de 48). */
  sizes: DetailSize[];
  /** Los objetos a 48 px por nombre, para saber su tamaño y su sitio en la casilla. */
  objects: Map<string, Texture>;
  /** Las hojas del suelo de los pueblos, en memoria (townFloor.ts las compone por trozo). */
  town: TownSheets;
  /** bordes.png y bordes-orilla.png en memoria (recortan el pueblo por la costa). */
  edgePixels: Rgba;
  rimPixels: Rgba;
}

/** Tamaños de casilla a los que se reducen las hojas de 48 px: los horneados con bordes. */
export function detailSizes(tile: number): number[] {
  const { bakeCells, layers } = rules.surface.lod;
  const out = new Set<number>();
  for (const px of bakeCells) {
    if (px < layers.edges || px >= tile) continue;
    out.add(tile / reduceFactor(tile, px));
  }
  return [...out].sort((a, b) => a - b);
}

/** Las hojas de 48 px reducidas a `factor` (1 = a su tamaño), como texturas. */
function detailSize(px: DetailPixels, factor: number): DetailSize {
  const S = DETAIL_SHARE;
  const thin = lineShare(factor);
  const mask = (x: Rgba, share: number) => {
    const r = reduceMask(x, factor, share);
    return sourceOf(r.rgba, r.width, r.height);
  };
  const objects = new Map<string, Texture>();
  for (const [name, img] of px.objects) {
    const r = reduceColor(img, factor, S.objects);
    objects.set(name, new Texture({ source: sourceOf(r.rgba, r.width, r.height) }));
  }
  const edges = mask(px.edges, S.edges);
  return {
    tile: px.tile / factor,
    biomes: mask(px.biomes, thin),
    edges,
    foam: factor > 1 ? mask(px.edges, thin) : edges,
    rims: mask(px.rims, thin),
    water: mask(px.water, S.water),
    clipped: mask(px.clipped, thin),
    waves: mask(px.waves, S.water),
    objects,
  };
}

async function loadDetail(): Promise<DetailSheets> {
  const px = await loadDetailPixels();
  const sizes = [...detailSizes(px.tile), px.tile].map((t) => detailSize(px, px.tile / t));
  return {
    tile: px.tile,
    sizes,
    objects: sizes[sizes.length - 1]!.objects,
    edgePixels: px.edges,
    rimPixels: px.rims,
    town: px.town,
  };
}

/**
 * Una imagen como hoja sin suavizado, con sus versiones reducidas. Con un <img> normal y no con
 * Assets.load: este decodifica en un worker, y hay navegadores (y el Chrome sin ventana de las
 * pruebas) donde se queda colgado.
 */
async function loadSheet(
  url: string,
  atlas: AtlasDef,
  minOn: Record<number, number>,
): Promise<Sheet> {
  const img = new Image();
  img.src = url;
  await img.decode();
  const full = { source: nearest(Texture.from(img).source), atlas };
  const read = document.createElement('canvas');
  read.width = img.naturalWidth;
  read.height = img.naturalHeight;
  const g = read.getContext('2d')!;
  g.drawImage(img, 0, 0);
  const src = g.getImageData(0, 0, read.width, read.height);
  const reduced = REDUCE_FACTORS.map((f) => {
    const r = reduceSheet(src.data, src.width, atlas, minOn[f] ?? f * f, f);
    return {
      source: sourceOf(r.rgba, r.width, r.height),
      atlas: { ...atlas, tile: r.tile, margin: 0, spacing: 0 },
    };
  });
  return [...reduced, full].sort((a, b) => a.atlas.tile - b.atlas.tile);
}

export class TileAtlas {
  private readonly cache = new Map<string, Texture>();

  private constructor(
    private readonly kenney: Sheet,
    private readonly detail: DetailSheets,
  ) {}

  static async load(): Promise<TileAtlas> {
    const [k, d] = await Promise.all([
      loadSheet(kenneyUrl, TILESET.atlas.kenney!, REDUCE_MIN_ON.kenney),
      loadDetail(),
    ]);
    return new TileAtlas(k, d);
  }

  /** Lado en texeles de las casillas del suelo de cerca. */
  get detailTile(): number {
    return this.detail.tile;
  }

  /** Las hojas del suelo del tamaño más pequeño que no se quede corto para `px` (48 sin `px`). */
  private sized(px: number): DetailSize {
    const { sizes } = this.detail;
    return sizes.find((s) => s.tile >= px) ?? sizes[sizes.length - 1]!;
  }

  /** Una casilla (col, row) de una hoja del suelo, guardada por su clave y su tamaño. */
  private detailCut(
    key: string,
    px: number,
    pick: (s: DetailSize) => TextureSource,
    col: number,
    row: number,
  ): Texture {
    const size = this.sized(px);
    const k = `${key}@${size.tile}`;
    let tex = this.cache.get(k);
    if (!tex) {
      const t = size.tile;
      tex = new Texture({ source: pick(size), frame: new Rectangle(col * t, row * t, t, t) });
      this.cache.set(k, tex);
    }
    return tex;
  }

  /**
   * Dibujo de un bioma: su fila (orden de surface.json), variante y capa (0 sombra, 1 luz), a 48 px
   * o reducido a la casilla de `px`.
   */
  biomeDetail(biome: number, variant: number, layer: number, px = Infinity): Texture {
    const key = `b:${biome}:${variant}:${layer}`;
    return this.detailCut(key, px, (s) => s.biomes, variant * 2 + layer, biome);
  }

  /**
   * Borde: el blanco (lo que entra) o su orilla, por fila y columna (0..19). La fila de la espuma
   * (`detail.foamRow`) sale de la reducida como lo fino.
   */
  edgeDetail(row: number, col: number, rim = false, px = Infinity): Texture {
    const key = `e:${rim ? 1 : 0}:${row}:${col}`;
    const foam = !rim && row === TILESET.detail.foamRow;
    const pick = (s: DetailSize) => (rim ? s.rims : foam ? s.foam : s.edges);
    return this.detailCut(key, px, pick, col % EDGE_COLUMNS, row);
  }

  /** El dibujo del bioma que entra por una pareja, recortado por su borde (detailSheets.ts). */
  clippedDetail(pair: number, variant: number, layer: number, col: number, px = Infinity): Texture {
    const row = clipRow(pair, variant, layer, TILESET.detail.variants);
    return this.detailCut(`c:${row}:${col}`, px, (s) => s.clipped, col, row);
  }

  /** Las olas que entran por el borde de una pareja con `waves`: fotograma, capa y columna. */
  clippedWaves(pair: number, frame: number, layer: number, col: number, px = Infinity): Texture {
    const row = waveRow(pair, frame, layer, TILESET.detail.waterFrames);
    return this.detailCut(`cw:${row}:${col}`, px, (s) => s.waves, col, row);
  }

  /** Un fotograma del agua, capa 0 sombra / 1 luz. */
  waterDetail(frame: number, layer: number, px = Infinity): Texture {
    return this.detailCut(`w:${frame}:${layer}`, px, (s) => s.water, frame * 2 + layer, 0);
  }

  /**
   * El objeto a color de un nombre de tileset.json (null si aún no tiene dibujo), a 48 px o
   * reducido a la casilla de `px`. Su tamaño y su sitio salen siempre del de 48 (`objectDetail`
   * sin `px`), para que no se mueva al cambiar de horneado.
   */
  objectDetail(name: string, px = Infinity): Texture | null {
    if (!this.detail.objects.has(name)) return null;
    return this.sized(px).objects.get(name) ?? null;
  }

  /** Las hojas del suelo de los pueblos (art/terreno/pueblo/), en memoria. */
  get townSheets(): TownSheets {
    return this.detail.town;
  }

  /** bordes.png y bordes-orilla.png en memoria. */
  get edgePixels(): { edges: Rgba; rims: Rgba } {
    return { edges: this.detail.edgePixels, rims: this.detail.rimPixels };
  }

  /** El tile (col, row) de la versión más pequeña que no se quede corta para `px` en pantalla. */
  private cut(key: string, sheet: Sheet, col: number, row: number, px: number) {
    const size = sheet.find((s) => s.atlas.tile >= px) ?? sheet[sheet.length - 1]!;
    const k = `${key}:${size.atlas.tile}`;
    let tex = this.cache.get(k);
    if (!tex) {
      const r = cellRect(size.atlas, col, row);
      tex = new Texture({ source: size.source, frame: new Rectangle(r.x, r.y, r.w, r.h) });
      this.cache.set(k, tex);
    }
    return tex;
  }

  /**
   * Un tile de la hoja de Kenney por su nombre en tileset.json (null si no está), en la versión
   * que mejor va a `px` píxeles de pantalla (sin `px`, a su tamaño).
   */
  tile(name: string, px = Infinity): Texture | null {
    const cell = nameCell(TILESET, name);
    if (!cell) return null;
    return this.cut(`k:${name}`, this.kenney, cell[0], cell[1], px);
  }
}
