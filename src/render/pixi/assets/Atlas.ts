// Las hojas de tiles de la superficie en Pixi: la de Kenney (art/kenney-1bit) y la de bordes
// (art/terrain/edges.png), recortadas según data/tileset.json. Todo sin suavizado. De cada hoja se
// guardan también copias con los tiles a la mitad y a un cuarto (reduceTiles.ts) para las
// casillas de 8 y 4 px.
import { Rectangle, Texture, type TextureSource } from 'pixi.js';
import kenneyUrl from '../../../../art/kenney-1bit/tilesheet.png?url';
import terrainUrl from '../../../../art/terrain/edges.png?url';
import { loadDetailPixels } from '../../surface/detailPixels';
import type { TownSheets } from '../../surface/townFloor';
import { EDGE_COLUMNS, clipRow, waveRow, type Rgba } from './detailSheets';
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

/** Las hojas del suelo a 48 px (art/terreno/), a su tamaño, y la de lo que entra ya recortado. */
interface DetailSheets {
  tile: number;
  biomes: TextureSource;
  edges: TextureSource;
  rims: TextureSource;
  water: TextureSource;
  clipped: TextureSource;
  waves: TextureSource;
  /** Objetos a color por nombre, a su tamaño. */
  objects: Map<string, Texture>;
  /** Las hojas del suelo de los pueblos, en memoria (townFloor.ts las compone por trozo). */
  town: TownSheets;
  /** bordes.png y bordes-orilla.png en memoria (recortan el pueblo por la costa). */
  edgePixels: Rgba;
  rimPixels: Rgba;
}

async function loadDetail(): Promise<DetailSheets> {
  const px = await loadDetailPixels();
  const src = (x: Rgba) => sourceOf(x.rgba, x.width, x.height);
  const objects = new Map<string, Texture>();
  for (const [name, img] of px.objects) objects.set(name, new Texture({ source: src(img) }));
  return {
    tile: px.tile,
    biomes: src(px.biomes),
    edges: src(px.edges),
    rims: src(px.rims),
    water: src(px.water),
    clipped: src(px.clipped),
    waves: src(px.waves),
    objects,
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
    private readonly terrain: Sheet,
    private readonly detail: DetailSheets,
  ) {}

  static async load(): Promise<TileAtlas> {
    const [k, t, d] = await Promise.all([
      loadSheet(kenneyUrl, TILESET.atlas.kenney!, REDUCE_MIN_ON.kenney),
      loadSheet(terrainUrl, TILESET.atlas.terrain!, REDUCE_MIN_ON.terrain),
      loadDetail(),
    ]);
    return new TileAtlas(k, t, d);
  }

  /** Lado en texeles de las casillas del suelo de cerca. */
  get detailTile(): number {
    return this.detail.tile;
  }

  /** Una casilla (col, row) de una hoja del suelo de cerca, guardada por su clave. */
  private detailCut(key: string, source: TextureSource, col: number, row: number): Texture {
    let tex = this.cache.get(key);
    if (!tex) {
      const t = this.detail.tile;
      tex = new Texture({ source, frame: new Rectangle(col * t, row * t, t, t) });
      this.cache.set(key, tex);
    }
    return tex;
  }

  /** Dibujo de un bioma a 48 px: su fila (orden de surface.json), variante y capa (0 sombra, 1 luz). */
  biomeDetail(biome: number, variant: number, layer: number): Texture {
    return this.detailCut(
      `b48:${biome}:${variant}:${layer}`,
      this.detail.biomes,
      variant * 2 + layer,
      biome,
    );
  }

  /** Borde a 48 px: el blanco (lo que entra) o su orilla, por fila y columna (0..19). */
  edgeDetail(row: number, col: number, rim = false): Texture {
    const src = rim ? this.detail.rims : this.detail.edges;
    return this.detailCut(`e48:${rim ? 1 : 0}:${row}:${col}`, src, col % EDGE_COLUMNS, row);
  }

  /** El dibujo del bioma que entra por una pareja, recortado por su borde (detailSheets.ts). */
  clippedDetail(pair: number, variant: number, layer: number, col: number): Texture {
    const row = clipRow(pair, variant, layer, TILESET.detail.variants);
    return this.detailCut(`c48:${row}:${col}`, this.detail.clipped, col, row);
  }

  /** Las olas que entran por el borde de una pareja con `waves`: fotograma, capa y columna. */
  clippedWaves(pair: number, frame: number, layer: number, col: number): Texture {
    const row = waveRow(pair, frame, layer, TILESET.detail.waterFrames);
    return this.detailCut(`cw48:${row}:${col}`, this.detail.waves, col, row);
  }

  /** El objeto a color de un nombre de tileset.json (null si aún no tiene dibujo). */
  objectDetail(name: string): Texture | null {
    return this.detail.objects.get(name) ?? null;
  }

  /** Las hojas del suelo de los pueblos (art/terreno/pueblo/), en memoria. */
  get townSheets(): TownSheets {
    return this.detail.town;
  }

  /** bordes.png y bordes-orilla.png en memoria. */
  get edgePixels(): { edges: Rgba; rims: Rgba } {
    return { edges: this.detail.edgePixels, rims: this.detail.rimPixels };
  }

  /** Un fotograma del agua a 48 px, capa 0 sombra / 1 luz. */
  waterDetail(frame: number, layer: number): Texture {
    return this.detailCut(`w48:${frame}:${layer}`, this.detail.water, frame * 2 + layer, 0);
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

  /** Un tile de borde: fila de edges.png (pareja o espuma) y máscara 0..15. */
  edge(row: number, mask: number, px = Infinity): Texture {
    return this.cut(`t:${row}:${mask}`, this.terrain, mask & 15, row, px);
  }
}
