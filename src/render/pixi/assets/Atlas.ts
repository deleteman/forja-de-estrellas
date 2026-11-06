// Las hojas de tiles de la superficie en Pixi: la de Kenney (art/kenney-1bit) y la de bordes
// (art/terrain/edges.png), recortadas según data/tileset.json. Todo sin suavizado. De cada hoja se
// guardan también copias con los tiles a la mitad y a un cuarto (reduceTiles.ts) para las
// casillas de 8 y 4 px.
import { Rectangle, Texture, type TextureSource } from 'pixi.js';
import kenneyUrl from '../../../../art/kenney-1bit/tilesheet.png?url';
import terrainUrl from '../../../../art/terrain/edges.png?url';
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
  ) {}

  static async load(): Promise<TileAtlas> {
    const [k, t] = await Promise.all([
      loadSheet(kenneyUrl, TILESET.atlas.kenney!, REDUCE_MIN_ON.kenney),
      loadSheet(terrainUrl, TILESET.atlas.terrain!, REDUCE_MIN_ON.terrain),
    ]);
    return new TileAtlas(k, t);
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
