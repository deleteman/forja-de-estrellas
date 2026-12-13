// Cómo se ve cada casilla de la superficie con tiles (render Pixi), a partir de la escena de siempre
// (surfaceScene.ts): el color de su bioma en la paleta con el sombreado de su relieve y los tintes
// de la vida (microbios, territorio, radiación, quemado); lo que va encima (árbol, roca, ciudad de
// su etapa, campo, camino, puerto) elegido con semilla; el borde con la vecina de otro terreno, la
// espuma de la costa y la línea de frontera donde cambia el dueño. Y una firma por casilla para
// saber qué trozos hay que volver a hornear. Puro: no importa pixi.js.
import { SURFACE, tileLevel, type SurfaceLevel } from '../../../rules/surface';
import { LIFE_LOOK, STAGE_LOOKS } from '../../../rules/surfaceLife';
import type { SurfaceRules } from '../../../rules/config';
import type { SurfaceScene } from '../../surfaceScene';
import { SURFACE_ENTITIES } from '../../surface/registry';
import type { Palette } from '../assets/Palette';
import { resolveRef, type TilesetData } from '../assets/Tileset';
import { E, N, S, W, mask4 } from './Autotile';
import { detailLooks, type DetailLooks } from './detailLooks';
import { shadeColor, shadeMap } from './Shading';

/** Filas de art/terrain/edges.png: una por pareja de edges.pairs y la espuma la última. */
export const EDGE_WATER = 0;
export const EDGE_ICE = 1;
export const EDGE_SAND = 2;
export const EDGE_FOAM = 3;

/** Etapas de la vida en el orden de surface.json (la 0 es Tribus). */
const STAGE_IDS = Object.keys(STAGE_LOOKS);

export interface TileLooks {
  cols: number;
  rows: number;
  /** Color del suelo (0xrrggbb), ya sombreado y teñido. */
  fill: Uint32Array;
  /** Índice en `props` de lo que va encima, o -1. */
  prop: Int16Array;
  /** Cuartos de vuelta (0..3, en el sentido del reloj) con que se gira lo de encima. */
  propRot: Uint8Array;
  propTint: Uint32Array;
  /** Borde con la vecina de otro terreno: máscara 0..15 y fila de edges.png (-1: ninguno). */
  edge: Uint8Array;
  edgeRow: Int8Array;
  edgeTint: Uint32Array;
  /** Espuma de costa (máscara 0..15; solo en el agua). */
  foam: Uint8Array;
  /** Frontera: lados donde cambia el dueño (máscara 0..15) y su color. */
  border: Uint8Array;
  borderTint: Uint32Array;
  /** 1 en el agua que se mueve (mar y mar profundo). */
  water: Uint8Array;
  /** Bioma de cada casilla (índice de surface.json, fila de biomes48). */
  biome: Uint8Array;
  /** El suelo a 48 px: variante del bioma y parejas de borde (detailLooks.ts). */
  detail: DetailLooks;
  /** Nombres de la hoja de Kenney de cada índice de `prop`. */
  props: string[];
  /** Firma de cada casilla: si cambia, hay que rehornear su trozo. */
  sig: Uint32Array;
}

export interface TileLookInput {
  scene: SurfaceScene;
  seed: number;
  planetId: number;
  tileset: TilesetData;
  palette: Palette;
  surface: SurfaceRules;
}

/** Entero pseudoaleatorio fijo para (semilla, planeta, casilla, sal). */
export function tileHash(seed: number, planetId: number, k: number, salt = 0): number {
  let h = Math.imul(seed ^ 0x9e3779b1, 0x85ebca6b) ^ Math.imul(planetId + 1, 0xc2b2ae35);
  h = Math.imul(h ^ (k + 0x27d4eb2f), 0x165667b1) ^ Math.imul(salt + 7, 0x27d4eb2f);
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d);
  h ^= h >>> 12;
  return h >>> 0;
}

function mix(a: number, b: number, t: number): number {
  const c = (s: number) => Math.round(((a >> s) & 255) + (((b >> s) & 255) - ((a >> s) & 255)) * t);
  return (c(16) << 16) | (c(8) << 8) | c(0);
}

/** Lo que mide la firma: cambia si cambia cualquier cosa que se hornea en la casilla. */
function signature(values: readonly number[]): number {
  let h = 0x811c9dc5;
  for (const v of values) {
    h ^= v >>> 0;
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Entidades que dan el aspecto de su casilla con tiles (el volcán: su ladera y su cima). */
const LOOK_ENTITIES = SURFACE_ENTITIES.filter((e) => e.tileLook);

export function tileLooks(input: TileLookInput): TileLooks {
  const { scene, seed, planetId, tileset, palette, surface } = input;
  const { map, layer, decor } = scene;
  const { cols, rows } = map;
  const n = cols * rows;
  const out: TileLooks = {
    cols,
    rows,
    fill: new Uint32Array(n),
    prop: new Int16Array(n).fill(-1),
    propRot: new Uint8Array(n),
    propTint: new Uint32Array(n),
    edge: new Uint8Array(n),
    edgeRow: new Int8Array(n).fill(-1),
    edgeTint: new Uint32Array(n),
    foam: new Uint8Array(n),
    border: new Uint8Array(n),
    borderTint: new Uint32Array(n),
    water: new Uint8Array(n),
    biome: new Uint8Array(n),
    detail: { variant: new Uint8Array(0), pairs: new Uint8Array(0), pairTint: new Uint32Array(0) },
    props: [],
    sig: new Uint32Array(n),
  };
  const propIndex = new Map<string, number>();
  const propOf = (ref: string, k: number, salt: number): number => {
    const names = resolveRef(tileset, ref);
    if (names.length === 0) return -1;
    const name = names[tileHash(seed, planetId, k, salt) % names.length]!;
    let i = propIndex.get(name);
    if (i === undefined) {
      i = out.props.length;
      out.props.push(name);
      propIndex.set(name, i);
    }
    return i;
  };
  const role = (r: string) => palette.color(r);
  const snap = (hex: string) => palette.snap(hex);
  const biomeIds = SURFACE.biomes.map((b) => b.id);
  const biomeIndex = (k: number): number => {
    const g = layer.growth[k]!;
    const b = g >= 0 ? g : map.biome[k]!;
    return biomeIds[b] ? b : Math.max(0, biomeIds.indexOf('rock'));
  };
  const biomeAt = (k: number): string => biomeIds[biomeIndex(k)]!;
  const levels: SurfaceLevel[] = [];
  for (let k = 0; k < n; k++) levels.push(tileLevel(map.rel[k]!, surface));
  const shade = shadeMap(levels, cols, rows, tileset.shading);
  const isSea = (k: number) => map.rel[k]! < 0;
  const biomeIs = (k: number, id: string) => biomeAt(k) === id;
  const waterColor = role(tileset.water.coast);
  const microbe = snap(LIFE_LOOK.microbeTint);
  const fallout = snap(LIFE_LOOK.falloutTint);
  const scorch = snap(LIFE_LOOK.scorchTint);
  const scorched = scene.scorched === true;

  for (let k = 0; k < n; k++) {
    const id = biomeAt(k);
    const def = tileset.biomes[id];
    let own: { fill: string; prop: boolean } | null = null;
    for (const e of LOOK_ENTITIES) if ((own = e.tileLook!(scene, k))) break;
    let color = def ? role(def.fill) : role('relief.rock');
    const river = !!layer.rivers?.[k];
    if (river) color = waterColor;
    // Lo que trae su propio sombreado (la ladera del volcán) no lleva además el del relieve. El río
    // lleva la luz del agua de costa, no la de su tierra: así empalma sin junta con el mar.
    if (river) color = shadeColor(color, tileset.shading.levels.coast ?? 1);
    else color = own ? snap(own.fill) : shadeColor(color, shade[k]!);
    if (layer.microbes[k]) color = mix(color, microbe, LIFE_LOOK.tintShare);
    const owner = layer.owner[k]!;
    const civ = owner ? scene.civs.get(owner) : undefined;
    if (civ) color = mix(color, snap(civ.color), LIFE_LOOK.territoryShare);
    if (scene.fallout && !isSea(k)) color = mix(color, fallout, LIFE_LOOK.falloutShare);
    if (scorched) color = mix(color, scorch, LIFE_LOOK.scorchShare);
    out.fill[k] = color;
    // Agua que se mueve: bajo el mar, menos el hielo, la lava y lo que no tiene agua (`still`).
    const still = SURFACE.biomes[map.biome[k]!]?.still === true;
    out.water[k] = isSea(k) && !still && !biomeIs(k, 'sea_ice') && !biomeIs(k, 'lava') ? 1 : 0;

    // Lo que va encima: lo construido manda; si no, lo del bioma con su densidad.
    const town = decor.urban[k]!;
    if (town) {
      const look = scene.civs.get(town);
      const stage = STAGE_IDS[Math.max(0, Math.min(STAGE_IDS.length - 1, look?.rel ?? 0))] ?? '';
      const refs = tileset.cities[stage] ?? [];
      const ref = refs[tileHash(seed, planetId, k, 3) % Math.max(1, refs.length)];
      if (ref) {
        out.prop[k] = propOf(ref, k, 4);
        out.propTint[k] = look ? snap(look.color) : role('ui.text');
      }
    } else if (decor.roads[k]) {
      // El camino sigue a sus vecinos (otros caminos o la ciudad): recto, curva o cruce.
      const links = mask4(k, cols, rows, (j) => !!decor.roads[j] || !!decor.urban[j]);
      const [name, rot] = roadTile(links);
      out.prop[k] = propOf(`kenney:${name}`, k, 5);
      out.propRot[k] = rot;
      out.propTint[k] = role('relief.rock');
    } else if (decor.fields[k]) {
      const crops = tileset.life.crops;
      if (Array.isArray(crops) && crops[0]) out.prop[k] = propOf(crops[0], k, 6);
      out.propTint[k] = role('biome.dry');
    } else if (def && !river && def.props.length > 0 && (!own || own.prop)) {
      const roll = (tileHash(seed, planetId, k, 1) % 10000) / 10000;
      if (own || roll < def.propDensity) {
        const ref = def.props[tileHash(seed, planetId, k, 2) % def.props.length]!;
        out.prop[k] = propOf(ref, k, 2);
        out.propTint[k] = shadeColor(color, 0.6);
      }
    }

    // Bordes: la tierra junto al agua, la tierra junto al hielo y el pasto junto a la arena.
    if (!isSea(k)) {
      const toWater = mask4(k, cols, rows, isSea);
      if (toWater) {
        out.edge[k] = toWater;
        out.edgeRow[k] = EDGE_WATER;
        out.edgeTint[k] = shadeColor(waterColor, shade[k]!);
      } else {
        const toIce = mask4(k, cols, rows, (j) => biomeIs(j, 'sea_ice') || biomeIs(j, 'snow'));
        const toSand = biomeIs(k, 'grass') ? mask4(k, cols, rows, (j) => biomeIs(j, 'desert')) : 0;
        if (toIce && !biomeIs(k, 'snow')) {
          out.edge[k] = toIce;
          out.edgeRow[k] = EDGE_ICE;
          out.edgeTint[k] = role('biome.ice');
        } else if (toSand) {
          out.edge[k] = toSand;
          out.edgeRow[k] = EDGE_SAND;
          out.edgeTint[k] = role('biome.desert');
        }
      }
      // Frontera: una línea del color de la bandera donde cambia el dueño (solo en tierra).
      if (civ) {
        out.border[k] = mask4(k, cols, rows, (j) => !isSea(j) && layer.owner[j] !== owner);
        out.borderTint[k] = snap(civ.color);
      }
    } else {
      out.foam[k] = out.water[k] ? mask4(k, cols, rows, (j) => !isSea(j)) : 0;
    }
  }
  // El suelo a 48 px: variante con semilla y parejas de borde, cada una con el color de la casilla
  // vecina que entra. El río lleva el dibujo del agua (`detail.riverBiome`), no el de su bioma.
  const river = (k: number) => !isSea(k) && !!layer.rivers?.[k];
  const riverBiome = biomeIds.indexOf(tileset.detail.riverBiome);
  for (let k = 0; k < n; k++) out.biome[k] = river(k) ? riverBiome : biomeIndex(k);
  out.detail = detailLooks({
    cols,
    rows,
    detail: tileset.detail,
    cell: (k) => ({ sea: isSea(k), river: river(k), biome: biomeAt(k) }),
    fill: (k) => out.fill[k]!,
    variant: (k) => tileHash(seed, planetId, k, 9),
  });
  const P = tileset.detail.pairs.length;
  for (const port of decor.ports) {
    const ref = tileset.cities.port?.[0];
    if (ref) {
      out.prop[port.tile] = propOf(ref, port.tile, 7);
      out.propTint[port.tile] = role('ui.text');
    }
  }
  for (let k = 0; k < n; k++) {
    out.sig[k] = signature([
      out.fill[k]!,
      out.prop[k]! | (out.propRot[k]! << 12),
      out.propTint[k]!,
      out.edge[k]! | (out.edgeRow[k]! << 4) | (out.foam[k]! << 8) | (out.border[k]! << 12),
      out.edgeTint[k]!,
      out.borderTint[k]!,
      out.water[k]!,
      out.biome[k]! | (out.detail.variant[k]! << 8),
      ...out.detail.pairs.subarray(k * P, k * P + P),
    ]);
  }
  return out;
}

/**
 * El tile de camino y su giro según hacia dónde sigue (máscara N1 E2 S4 O8). Hay tres dibujos: el
 * recto (norte-sur; girado, este-oeste), la curva (sur-este; girada, las otras tres) y el cruce
 * (tres o cuatro salidas). Un camino suelto o con una sola salida va recto en esa dirección.
 */
export function roadTile(mask: number): ['road_v' | 'road_corner' | 'road_cross', number] {
  const ns = mask & (N | S);
  const ew = mask & (E | W);
  const count = [N, E, S, W].filter((b) => mask & b).length;
  if (count >= 3) return ['road_cross', 0];
  if (!ew) return ['road_v', 0];
  if (!ns) return ['road_v', 1];
  if (mask === (S | E)) return ['road_corner', 0];
  if (mask === (S | W)) return ['road_corner', 1];
  if (mask === (N | W)) return ['road_corner', 2];
  return ['road_corner', 3];
}
