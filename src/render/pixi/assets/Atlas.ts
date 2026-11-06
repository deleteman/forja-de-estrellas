// Las hojas de tiles de la superficie en Pixi: la de Kenney (art/kenney-1bit) y la de bordes
// (art/terrain/edges.png), recortadas según data/tileset.json. Todo sin suavizado.
import { Rectangle, Texture, type TextureSource } from 'pixi.js';
import kenneyUrl from '../../../../art/kenney-1bit/tilesheet.png?url';
import terrainUrl from '../../../../art/terrain/edges.png?url';
import { TILESET, cellRect, nameCell, type AtlasDef } from './Tileset';

/**
 * Una imagen como textura sin suavizado. Con un <img> normal y no con Assets.load: este decodifica
 * en un worker, y hay navegadores (y el Chrome sin ventana de las pruebas) donde se queda colgado.
 */
async function loadImage(url: string): Promise<TextureSource> {
  const img = new Image();
  img.src = url;
  await img.decode();
  const tex = Texture.from(img);
  tex.source.scaleMode = 'nearest';
  return tex.source;
}

export class TileAtlas {
  private readonly cache = new Map<string, Texture>();

  private constructor(
    private readonly kenney: TextureSource,
    private readonly terrain: TextureSource,
  ) {}

  static async load(): Promise<TileAtlas> {
    const [k, t] = await Promise.all([loadImage(kenneyUrl), loadImage(terrainUrl)]);
    return new TileAtlas(k, t);
  }

  private cut(key: string, source: TextureSource, atlas: AtlasDef, col: number, row: number) {
    let tex = this.cache.get(key);
    if (!tex) {
      const r = cellRect(atlas, col, row);
      tex = new Texture({ source, frame: new Rectangle(r.x, r.y, r.w, r.h) });
      this.cache.set(key, tex);
    }
    return tex;
  }

  /** Un tile de la hoja de Kenney por su nombre en tileset.json (null si no está). */
  tile(name: string): Texture | null {
    const cell = nameCell(TILESET, name);
    if (!cell) return null;
    return this.cut(`k:${name}`, this.kenney, TILESET.atlas.kenney!, cell[0], cell[1]);
  }

  /** Un tile de borde: fila de edges.png (pareja o espuma) y máscara 0..15. */
  edge(row: number, mask: number): Texture {
    return this.cut(`t:${row}:${mask}`, this.terrain, TILESET.atlas.terrain!, mask & 15, row);
  }
}
