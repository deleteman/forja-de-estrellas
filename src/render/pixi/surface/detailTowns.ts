// Los pueblos dentro del suelo de cerca a 48 px (fase 11, paso 4 de docs/fases/fase-11-suelo48.md):
// qué pueblos caen en cada trozo de DetailChunks, qué casillas son suyas (ahí no va el objeto de la
// casilla ni el icono de la ciudad), una firma que cambia si cambia su plano, y su suelo compuesto
// con las hojas (render/surface/townFloor.ts) en una imagen del tamaño del trozo. Puro.
import { townsIn, type NearTown, type TownsEnv } from '../../surface/buildings';
import {
  paintTown,
  sheetTile,
  townLook,
  type Rgba,
  type TownLook,
  type TownSheets,
} from '../../surface/townFloor';
import { SURFACE } from '../../../rules/surface';
import type { SurfaceScene } from '../../surfaceScene';
import { TILESET } from '../assets/Tileset';
import { pairColumns, type DetailLooks } from './detailLooks';
import { detailCells, detailGrid, detailSigs } from './detailPlan';

/** Los pueblos de un trozo. */
export interface ChunkTowns {
  towns: NearTown[];
  /** Casillas del mapa que son de algún pueblo (de este trozo o no). */
  cells: Set<number>;
  /** Cambia si cambia algo de sus planos (se mezcla con la firma del trozo). */
  sig: number;
}

/** Primera casilla (columna, fila) y tamaño en casillas de un trozo. */
export function chunkArea(chunk: number, cols: number, rows: number, size: number) {
  const { across } = detailGrid(cols, rows, size);
  const i0 = (chunk % across) * size;
  const j0 = Math.floor(chunk / across) * size;
  return { i0, j0, w: Math.min(size, cols - i0), h: Math.min(size, rows - j0) };
}

function mix(h: number, v: number): number {
  return Math.imul(h ^ (v | 0), 16777619) >>> 0;
}

/** Los pueblos del trozo `chunk`. */
export function chunkTowns(
  scene: SurfaceScene,
  env: TownsEnv,
  chunk: number,
  size: number,
): ChunkTowns {
  const { cols, rows } = scene.map;
  const { i0, j0, w, h } = chunkArea(chunk, cols, rows, size);
  const towns = townsIn(scene, env, i0, j0, w, h);
  const cells = new Set<number>();
  let sig = 2166136261;
  for (const t of towns) {
    for (const k of t.plan.tiles) cells.add(k);
    sig = mix(sig, t.plan.tile);
    sig = mix(sig, env.stageIds.indexOf(t.plan.stage) + 1);
    sig = mix(sig, t.plan.tiles.length);
    sig = mix(sig, t.plan.buildings.length);
    sig = mix(sig, t.plan.props.length);
    for (const b of t.plan.buildings) sig = mix(sig, b.x * 131 + b.y);
  }
  return { towns, cells, sig: towns.length > 0 ? sig : 0 };
}

/**
 * El suelo de los pueblos del trozo (transparente donde no hay pueblo), a `tile` texeles por casilla;
 * null si no cae ninguno. `snap` ajusta los colores (la paleta, en Pixi).
 */
export function bakeTownChunk(
  ct: ChunkTowns,
  sheets: TownSheets,
  area: { i0: number; j0: number; w: number; h: number },
  cols: number,
  stageIds: readonly string[],
  snap: (hex: string) => number,
): Rgba | null {
  if (ct.towns.length === 0) return null;
  const tile = sheetTile(sheets);
  const width = area.w * tile;
  const height = area.h * tile;
  const out: Rgba = { rgba: new Uint8ClampedArray(width * height * 4), width, height };
  const looks = new Map<string, TownLook>();
  let any = false;
  for (const t of ct.towns) {
    let look = looks.get(t.plan.stage);
    if (!look) looks.set(t.plan.stage, (look = townLook(t.plan.stage, stageIds, snap)));
    any =
      paintTown(out, sheets, {
        plan: t.plan,
        look,
        ox: t.di * tile,
        oy: (t.cj - area.j0) * tile,
        ci: t.ci,
        cj: t.cj,
        cols,
      }) || any;
  }
  return any ? out : null;
}

/**
 * Quita del suelo de los pueblos (`town`, el del trozo) lo que cae en el agua que entra en la casilla
 * de (x, y) texeles por la columna `col` de la fila `row` de bordes.png, y en su orilla: la costa
 * curva y su canto mojado se ven también junto a un pueblo.
 */
export function cutTown(
  town: Rgba,
  x: number,
  y: number,
  edges: Rgba,
  rims: Rgba,
  row: number,
  col: number,
  tile: number,
): void {
  const ex = col * tile;
  const ey = row * tile;
  const hit = (s: Rgba, i: number, j: number) =>
    s.rgba[((ey + j) * s.width + ex + i) * 4 + 3]! >= 128;
  for (let j = 0; j < tile; j++) {
    const Y = y + j;
    if (Y < 0 || Y >= town.height) continue;
    for (let i = 0; i < tile; i++) {
      const X = x + i;
      if (X < 0 || X >= town.width) continue;
      if (hit(edges, i, j) || hit(rims, i, j)) town.rgba[(Y * town.width + X) * 4 + 3] = 0;
    }
  }
}

/** Las parejas cuyo «lo otro» es agua (su bioma lleva `sea`): ahí el pueblo se recorta. */
export const SEA_PAIR = TILESET.detail.pairs.map(
  (pair) => !!SURFACE.biomes.find((b) => b.id === pair.other)?.sea,
);

/**
 * Recorta el suelo de los pueblos del trozo (`town`) por cada costa que entra en sus casillas
 * (`cutTown` con las parejas de SEA_PAIR): lo que entra del agua y su orilla no llevan pueblo.
 */
export function cutTownCoast(
  town: Rgba,
  ct: ChunkTowns,
  detail: DetailLooks,
  chunk: number,
  cols: number,
  rows: number,
  size: number,
  edges: Rgba,
  rims: Rgba,
  tile: number,
): void {
  const { i0, j0 } = chunkArea(chunk, cols, rows, size);
  const P = TILESET.detail.pairs.length;
  for (const k of detailCells(chunk, cols, rows, size)) {
    if (!ct.cells.has(k)) continue;
    const x = ((k % cols) - i0) * tile;
    const y = (Math.floor(k / cols) - j0) * tile;
    TILESET.detail.pairs.forEach((pair, p) => {
      const value = detail.pairs[k * P + p]!;
      if (!value || !SEA_PAIR[p]) return;
      for (const col of pairColumns(value)) cutTown(town, x, y, edges, rims, pair.row, col, tile);
    });
  }
}

/** Los pueblos de la escena que se dibuja (null: sin pueblos, como en un gigante). */
export interface DetailTowns {
  scene: SurfaceScene;
  env: TownsEnv;
}

/**
 * Firma de cada trozo del suelo a 48 px con la de sus pueblos mezclada (si cambia un plano, el trozo
 * se rehornea) y los pueblos de cada trozo, guardados mientras no cambien las casillas ni la escena.
 * La usan los dos renders (DetailChunks.ts y canvas/CanvasDetail.ts).
 */
export class ChunkSigs {
  private base: Uint32Array | null = null;
  private baseOf: unknown = null;
  private mixed: Uint32Array | null = null;
  private towns = new Map<number, ChunkTowns>();
  private townsOf: SurfaceScene | null = null;

  /**
   * Las firmas, con la de los pueblos mezclada en los trozos `visible`. `sigOf` es la firma por
   * casilla (tileLooks `sig`); se recalcula cuando cambia ese objeto.
   */
  update(
    sigOf: Uint32Array,
    cols: number,
    rows: number,
    size: number,
    visible: readonly number[],
    towns: DetailTowns | null,
  ): Uint32Array {
    if (this.baseOf !== sigOf) {
      this.base = detailSigs(sigOf, cols, rows, size);
      this.mixed = Uint32Array.from(this.base);
      this.baseOf = sigOf;
    }
    if (this.townsOf !== (towns?.scene ?? null)) {
      this.towns.clear();
      this.townsOf = towns?.scene ?? null;
    }
    const mixed = this.mixed!;
    for (const c of visible) mixed[c] = (this.base![c]! ^ this.townsAt(c, towns, size).sig) >>> 0;
    return mixed;
  }

  /** Los pueblos de un trozo (guardados mientras no cambie la escena). */
  townsAt(chunk: number, towns: DetailTowns | null, size: number): ChunkTowns {
    let ct = this.towns.get(chunk);
    if (!ct) {
      ct = towns
        ? chunkTowns(towns.scene, towns.env, chunk, size)
        : { towns: [], cells: new Set(), sig: 0 };
      this.towns.set(chunk, ct);
    }
    return ct;
  }

  reset(): void {
    this.base = null;
    this.baseOf = null;
    this.mixed = null;
    this.towns.clear();
    this.townsOf = null;
  }
}
