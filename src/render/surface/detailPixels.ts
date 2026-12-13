// Las hojas del suelo a 48 px (art/terreno/) en memoria, como imágenes RGBA: las de los biomas,
// bordes, orilla y agua, lo que entra por cada pareja ya recortado (detailSheets.ts), los objetos a
// color y las del suelo de los pueblos. Las cargan los dos renders: Pixi hace texturas con ellas
// (pixi/assets/Atlas.ts) y el Canvas compone los trozos con ellas (canvas/detailCompose.ts).
// Se cargan con <img>, no con Assets.load (ver Atlas.ts).
import biomes48Url from '../../../art/terreno/biomas.png?url';
import edges48Url from '../../../art/terreno/bordes.png?url';
import rims48Url from '../../../art/terreno/bordes-orilla.png?url';
import water48Url from '../../../art/terreno/agua.png?url';
import townFloorsUrl from '../../../art/terreno/pueblo/suelos.png?url';
import townStreetsUrl from '../../../art/terreno/pueblo/calles.png?url';
import townEdgesUrl from '../../../art/terreno/pueblo/bordes.png?url';
import townPlazaUrl from '../../../art/terreno/pueblo/plaza.png?url';
import townFireUrl from '../../../art/terreno/pueblo/fogata.png?url';
import townShadowsUrl from '../../../art/terreno/pueblo/sombras.png?url';
import { SURFACE } from '../../rules/surface';
import { clipSheet, clipWaves, type Rgba } from '../pixi/assets/detailSheets';
import { TILESET } from '../pixi/assets/Tileset';
import { objectName } from '../pixi/surface/detailProps';
import type { TownSheets } from './townFloor';

/** Los objetos a color del suelo a 48 px (art/terreno/objetos/, uno por nombre de tileset.json). */
const OBJECT_URLS = import.meta.glob('../../../art/terreno/objetos/*.png', {
  eager: true,
  query: '?url',
  import: 'default',
}) as Record<string, string>;

export interface DetailPixels {
  /** Lado en texeles de una casilla. */
  tile: number;
  biomes: Rgba;
  edges: Rgba;
  rims: Rgba;
  water: Rgba;
  /** El dibujo del bioma de cada pareja recortado por cada columna de su borde (clipSheet). */
  clipped: Rgba;
  /** Las olas recortadas por el borde de las parejas con `waves` (clipWaves). */
  waves: Rgba;
  /** Objetos a color por nombre de tileset.json `names`, a su tamaño. */
  objects: Map<string, Rgba>;
  town: TownSheets;
}

/** Los píxeles de una imagen. */
async function loadRgba(url: string): Promise<Rgba> {
  const img = new Image();
  img.src = url;
  await img.decode();
  const read = document.createElement('canvas');
  read.width = img.naturalWidth;
  read.height = img.naturalHeight;
  const g = read.getContext('2d')!;
  g.drawImage(img, 0, 0);
  const d = g.getImageData(0, 0, read.width, read.height);
  return { rgba: d.data, width: d.width, height: d.height };
}

async function loadObjects(): Promise<Map<string, Rgba>> {
  const out = new Map<string, Rgba>();
  await Promise.all(
    Object.entries(OBJECT_URLS).map(async ([path, url]) => {
      const name = objectName(path);
      if (name) out.set(name, await loadRgba(url));
    }),
  );
  return out;
}

export async function loadDetailPixels(): Promise<DetailPixels> {
  const [[biomes, edges, rims, water], objects, town] = await Promise.all([
    Promise.all([biomes48Url, edges48Url, rims48Url, water48Url].map(loadRgba)),
    loadObjects(),
    Promise.all(
      [townFloorsUrl, townStreetsUrl, townEdgesUrl, townPlazaUrl, townFireUrl, townShadowsUrl].map(
        loadRgba,
      ),
    ),
  ]);
  const [floors, streets, townEdges, plaza, fire, shadows] = town;
  const tile = TILESET.atlas.biomes48!.tile;
  const ids = SURFACE.biomes.map((x) => x.id);
  return {
    tile,
    biomes: biomes!,
    edges: edges!,
    rims: rims!,
    water: water!,
    clipped: clipSheet(edges!, biomes!, TILESET.detail, (id) => ids.indexOf(id), tile),
    waves: clipWaves(edges!, water!, TILESET.detail, tile),
    objects,
    town: {
      floors: floors!,
      streets: streets!,
      edges: townEdges!,
      plaza: plaza!,
      fire: fire!,
      shadows: shadows!,
    },
  };
}
