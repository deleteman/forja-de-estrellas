// Lo que entra en una casilla por un borde a 48 px lleva la textura de su bioma, no un color liso
// (art/terreno/LEEME.txt). Para no recortar con máscaras en la GPU, al cargar se hace una hoja con
// cada dibujo del bioma de cada pareja (sombra y luz de cada variante) ya recortado por cada columna
// de su borde: un texel queda si está en el blanco del borde y en el dibujo. Puro: no importa pixi.js.
import type { DetailDef } from './Tileset';

/** Una hoja RGBA en memoria. */
export interface Rgba {
  rgba: Uint8ClampedArray;
  width: number;
  height: number;
}

/** Columnas de bordes.png: 16 máscaras de lados y 4 esquinas de dentro. */
export const EDGE_COLUMNS = 20;

/** Fila de la hoja recortada de (pareja, variante, capa 0 = sombra / 1 = luz). */
export function clipRow(pair: number, variant: number, layer: number, variants: number): number {
  return (pair * variants + variant) * 2 + layer;
}

const OPAQUE = 128;

const on = (s: Rgba, x: number, y: number) => s.rgba[(y * s.width + x) * 4 + 3]! >= OPAQUE;

/**
 * Pinta en `out` (fila `outRow`) las EDGE_COLUMNS columnas de la fila `edgeRow` del borde, cada una
 * con el dibujo de la casilla (srcCol, srcRow) de `src` recortado por su blanco.
 */
function clipRowInto(
  out: Rgba,
  outRow: number,
  edges: Rgba,
  edgeRow: number,
  src: Rgba,
  srcCol: number,
  srcRow: number,
  tile: number,
): void {
  const bx = srcCol * tile;
  const by = srcRow * tile;
  const oy = outRow * tile;
  for (let col = 0; col < EDGE_COLUMNS; col++) {
    const ex = col * tile;
    const ey = edgeRow * tile;
    for (let y = 0; y < tile; y++) {
      for (let x = 0; x < tile; x++) {
        if (!on(edges, ex + x, ey + y) || !on(src, bx + x, by + y)) continue;
        const o = ((oy + y) * out.width + col * tile + x) * 4;
        out.rgba.fill(255, o, o + 4);
      }
    }
  }
}

function blank(rows: number, tile: number): Rgba {
  const width = EDGE_COLUMNS * tile;
  const height = rows * tile;
  return { rgba: new Uint8ClampedArray(width * height * 4), width, height };
}

/**
 * La hoja recortada: EDGE_COLUMNS columnas y pares × variantes × 2 filas de `tile` texeles.
 * `biomeRow` da la fila de biomas.png del bioma que entra en cada pareja.
 */
export function clipSheet(
  edges: Rgba,
  biomes: Rgba,
  detail: DetailDef,
  biomeRow: (biome: string) => number,
  tile: number,
): Rgba {
  const V = detail.variants;
  const out = blank(detail.pairs.length * V * 2, tile);
  detail.pairs.forEach((pair, p) => {
    for (let v = 0; v < V; v++) {
      for (let layer = 0; layer < 2; layer++) {
        const row = clipRow(p, v, layer, V);
        clipRowInto(out, row, edges, pair.row, biomes, v * 2 + layer, biomeRow(pair.other), tile);
      }
    }
  });
  return out;
}

/** Fila de la hoja de olas recortadas de (pareja, fotograma, capa 0 = sombra / 1 = luz). */
export function waveRow(pair: number, frame: number, layer: number, frames: number): number {
  return (pair * frames + frame) * 2 + layer;
}

/**
 * Las olas de agua.png recortadas por el borde de cada pareja: lo que entra en la casilla de tierra
 * se mueve igual que el mar de al lado. Filas: pares × fotogramas × 2 (las de las parejas sin
 * `waves` quedan vacías).
 */
export function clipWaves(edges: Rgba, water: Rgba, detail: DetailDef, tile: number): Rgba {
  const F = detail.waterFrames;
  const out = blank(detail.pairs.length * F * 2, tile);
  detail.pairs.forEach((pair, p) => {
    if (!pair.waves) return;
    for (let f = 0; f < F; f++) {
      for (let layer = 0; layer < 2; layer++) {
        clipRowInto(out, waveRow(p, f, layer, F), edges, pair.row, water, f * 2 + layer, 0, tile);
      }
    }
  });
  return out;
}
