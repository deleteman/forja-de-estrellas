// Plano de los pueblos (fase 11, hito 2; anexo 2 §3): de la semilla, la etapa, la raza y las
// casillas de una ciudad sale dónde va cada edificio sobre una rejilla fina (cada casilla partida en
// sub × sub subceldas). Puro y sin guardar nada: misma entrada, mismo plano. Los edificios son
// entradas de data/buildings.json (un edificio = una entrada) y los números, rules.surface.settlement.
import buildingsJson from '../../data/buildings.json';
import type { SettlementRules } from './config';
import { hashSeed } from './names';
import {
  KIND,
  settlementGround,
  type GroundGrid,
  type PlacedProp,
  type PropDef,
} from './settlementGround';

export type BuildingUse = 'house' | 'food' | 'work' | 'cult' | 'shelter';

export interface BuildingDef {
  id: string;
  label: string;
  race?: string;
  from: string;
  to?: string;
  sprite?: string;
  /** La misma imagen al triple (detailFactor), para el zoom cercano. */
  detail?: string;
  tile?: string;
  /** [ancho, fondo] en subceldas. */
  foot: [number, number];
  use: BuildingUse;
  weight: number;
  max?: number;
  center?: boolean;
}

export type LayoutStyle = 'ring' | 'organic' | 'grid';
export interface LayoutDef {
  style: LayoutStyle;
  feature: string | null;
}

export interface BuildingsData {
  layouts: Record<string, LayoutDef>;
  ruin: { tiles: string[] };
  /** Razas que usan los edificios de otra con sus variantes de color (otra carpeta). */
  skins?: Record<string, { from: string; folder: string } | string>;
  buildings: BuildingDef[];
  /** Lo que llena los huecos (settlementGround.ts). */
  props?: PropDef[];
}

export const BUILDINGS = buildingsJson as unknown as BuildingsData;
export { KIND };
export type { GroundGrid, PlacedProp, PropDef };

/** Un rectángulo en subceldas, relativo a la esquina de arriba a la izquierda de la casilla central. */
export interface SubRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface PlacedBuilding extends SubRect {
  def: BuildingDef;
}

export interface SettlementPlan {
  /** Casilla central (la de la ciudad) y subceldas por casilla. */
  tile: number;
  /** Etapa con la que se hizo (su suelo, su estilo). */
  stage: string;
  sub: number;
  /** Las casillas de tierra de la ciudad. */
  tiles: number[];
  buildings: PlacedBuilding[];
  /** Lo del centro: fogata o plaza. */
  features: Array<SubRect & { kind: string }>;
  /** Calles de las etapas en cuadrícula, en tramos. */
  streets: SubRect[];
  /** Qué es cada subcelda (hierba, suelo, camino, calle, plaza, edificio) y los objetos. */
  ground: GroundGrid | null;
  props: PlacedProp[];
}

/** Lo que hace falta para sacar el plano de una ciudad. */
export interface SettlementInput {
  tile: number;
  /** Casillas de la ciudad (la central incluida). */
  tiles: readonly number[];
  cols: number;
  rows: number;
  /** ¿Es tierra? Nada se construye en el agua. */
  isLand(k: number): boolean;
  /** Etapa (id de rules.life.stages) y su posición en la lista de etapas con ciudades. */
  stage: string;
  stageIds: readonly string[];
  /** Etapas desde Tribus (índice de buildingsPerTile). */
  rel: number;
  race: string;
  seed: number;
  planetId: number;
}

const skinned = new WeakMap<BuildingsData, Map<string, BuildingDef[]>>();

/**
 * Los edificios propios de una raza: los que llevan su `race` o, con una piel (`skins`), los de la
 * raza de la que la toma con las imágenes de su carpeta (sin las de detalle, que no tiene).
 */
function ownBuildings(race: string, data: BuildingsData): BuildingDef[] {
  let byRace = skinned.get(data);
  if (!byRace) skinned.set(data, (byRace = new Map()));
  let list = byRace.get(race);
  if (!list) {
    const skin = data.skins?.[race];
    if (skin && typeof skin === 'object') {
      list = data.buildings
        .filter((b) => b.race === skin.from && b.sprite)
        .map((b) => {
          const copy: BuildingDef = {
            ...b,
            id: `${race}_${b.id}`,
            race,
            sprite: b.sprite!.replace(/^(.*)\/([^/]+)$/, `${skin.folder}/$2`),
          };
          delete copy.detail;
          return copy;
        });
    } else {
      list = data.buildings.filter((b) => b.race === race);
    }
    byRace.set(race, list);
  }
  return list;
}

/** ¿Se levanta en esa etapa? */
function inStage(b: BuildingDef, at: number, stageIds: readonly string[]): boolean {
  const from = stageIds.indexOf(b.from);
  const to = b.to ? stageIds.indexOf(b.to) : stageIds.length - 1;
  return from >= 0 && from <= at && at <= to;
}

/**
 * Los edificios que puede levantar una raza en una etapa: los suyos si tiene alguno en esa etapa;
 * si no, los que no son de ninguna raza (Kenney teñido).
 */
export function buildingsFor(
  race: string,
  stage: string,
  stageIds: readonly string[],
  data: BuildingsData = BUILDINGS,
): BuildingDef[] {
  const at = stageIds.indexOf(stage);
  if (at < 0) return [];
  const own = ownBuildings(race, data).filter((b) => inStage(b, at, stageIds));
  if (own.length > 0) return own;
  return data.buildings.filter((b) => !b.race && inStage(b, at, stageIds));
}

/** Cómo se reparte una etapa (organic si buildings.json no la tiene). */
export function layoutFor(stage: string, data: BuildingsData = BUILDINGS): LayoutDef {
  return data.layouts[stage] ?? { style: 'organic', feature: null };
}

/**
 * Las casillas de cada ciudad: las de su civilización (`urban`) a `reach` o menos cuya ciudad más
 * cercana de esa civilización es ella.
 */
export function cityTilesOf(
  cities: ReadonlyArray<{ tile: number; civId: number }>,
  urban: Int32Array,
  cols: number,
  rows: number,
  index: number,
  reach: number,
): number[] {
  const c = cities[index]!;
  const ci = c.tile % cols;
  const cj = Math.floor(c.tile / cols);
  const dist = (a: number, b: number) => {
    let di = Math.abs((a % cols) - (b % cols));
    if (di > cols / 2) di = cols - di;
    return Math.hypot(di, Math.floor(a / cols) - Math.floor(b / cols));
  };
  const out: number[] = [];
  for (let dj = -reach; dj <= reach; dj++) {
    const j = cj + dj;
    if (j < 0 || j >= rows) continue;
    for (let di = -reach; di <= reach; di++) {
      const k = j * cols + ((((ci + di) % cols) + cols) % cols);
      if (urban[k] !== c.civId) continue;
      const mine = dist(k, c.tile);
      const closer = cities.some(
        (o, n) => n !== index && o.civId === c.civId && dist(k, o.tile) < mine,
      );
      if (!closer || k === c.tile) out.push(k);
    }
  }
  return out;
}

const key = (x: number, y: number) => `${x},${y}`;

/** El plano de una ciudad. */
export function settlementLayout(
  input: SettlementInput,
  s: SettlementRules,
  data: BuildingsData = BUILDINGS,
): SettlementPlan {
  const S = s.sub;
  const { cols } = input;
  const ci = input.tile % cols;
  const cj = Math.floor(input.tile / cols);
  const plan: SettlementPlan = {
    tile: input.tile,
    stage: input.stage,
    sub: S,
    tiles: input.tiles.filter((k) => input.isLand(k)),
    buildings: [],
    features: [],
    streets: [],
    ground: null,
    props: [],
  };
  // Subceldas donde se puede construir: las de las casillas de tierra de la ciudad.
  const offsets = plan.tiles.map((k) => {
    let di = (k % cols) - ci;
    if (di > cols / 2) di -= cols;
    if (di < -cols / 2) di += cols;
    return [di, Math.floor(k / cols) - cj] as const;
  });
  if (offsets.length === 0) return plan;
  // Rejilla de subceldas en arrays (con margen para el hueco): se puede construir y ya ocupada.
  const pad = s.gap + 1;
  const minX = Math.min(...offsets.map(([di]) => di)) * S - pad;
  const minY = Math.min(...offsets.map(([, dj]) => dj)) * S - pad;
  const W = (Math.max(...offsets.map(([di]) => di)) + 1) * S + pad - minX;
  const H = (Math.max(...offsets.map(([, dj]) => dj)) + 1) * S + pad - minY;
  const at = (x: number, y: number) =>
    x < minX || y < minY || x >= minX + W || y >= minY + H ? -1 : (y - minY) * W + (x - minX);
  const buildable = new Uint8Array(W * H);
  const usedGrid = new Uint8Array(W * H);
  const isUsed = (x: number, y: number) => {
    const i = at(x, y);
    return i >= 0 && usedGrid[i] === 1;
  };
  const cells: Array<[number, number]> = [];
  for (const [di, dj] of offsets) {
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        buildable[at(di * S + x, dj * S + y)] = 1;
        cells.push([di * S + x, dj * S + y]);
      }
    }
  }
  const cx = S / 2;
  const cy = S / 2;
  const hash = (x: number, y: number, salt: number) =>
    hashSeed(input.seed, input.planetId, input.tile, x, y, salt) / 4294967296;
  const fits = (x: number, y: number, w: number, h: number, gap: number) => {
    for (let j = y; j < y + h; j++) {
      for (let i = x; i < x + w; i++) if (buildable[at(i, j)] !== 1) return false;
    }
    for (let j = y - gap; j < y + h + gap; j++) {
      for (let i = x - gap; i < x + w + gap; i++) if (isUsed(i, j)) return false;
    }
    return true;
  };
  const take = (r: SubRect) => {
    for (let j = r.y; j < r.y + r.h; j++) {
      for (let i = r.x; i < r.x + r.w; i++) usedGrid[at(i, j)] = 1;
    }
  };

  const layout = layoutFor(input.stage, data);
  // Lo del centro (fogata o plaza).
  if (layout.feature) {
    const f = s.featureCells[layout.feature] ?? 2;
    const r = { x: Math.round(cx - f / 2), y: Math.round(cy - f / 2), w: f, h: f };
    if (fits(r.x, r.y, r.w, r.h, 0)) {
      take(r);
      plan.features.push({ ...r, kind: layout.feature });
    }
  }
  // Orden de los sitios: cada punto es el centro del pie del edificio.
  const far = Math.max(1, ...cells.map(([x, y]) => Math.hypot(x + 0.5 - cx, y + 0.5 - cy)));
  const ring = far * s.ringShare;
  const score = (x: number, y: number) => {
    const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
    const noise = hash(x, y, 0x51);
    if (layout.style === 'ring') return Math.abs(d - ring) + noise * s.jitter * 2;
    if (layout.style === 'organic') return d + noise * s.jitter * S;
    return d + noise * s.jitter;
  };
  const block = Math.max(2, s.block);
  const aligned = (v: number) => ((v % block) + block) % block === 1;
  const spots = cells
    .map(([x, y]) => ({ x, y, v: score(x, y) }))
    .sort((a, b) => a.v - b.v || a.y - b.y || a.x - b.x);

  // Lo ocupado solo crece: un sitio donde un pie no cupo ya no cabrá. Por cada pie (y modo) se
  // recuerda desde dónde seguir buscando.
  const from = new Map<string, number>();
  const place = (def: BuildingDef): boolean => {
    const [w, h] = def.foot;
    const mode = `${w},${h},${def.center ? 1 : 0}`;
    for (let n = from.get(mode) ?? 0; n < spots.length; n++) {
      from.set(mode, n);
      const p = spots[n]!;
      const x = p.x - Math.floor(w / 2);
      const y = p.y - Math.floor(h / 2);
      // En cuadrícula, los edificios empiezan justo después de una calle.
      if (layout.style === 'grid' && !def.center) {
        if (!aligned(x) || !aligned(y)) continue;
      }
      // En cuadrícula la calle ya hace de hueco.
      if (!fits(x, y, w, h, layout.style === 'grid' && !def.center ? 0 : s.gap)) continue;
      const r = { x, y, w, h };
      take(r);
      plan.buildings.push({ ...r, def });
      return true;
    }
    return false;
  };

  const pool = buildingsFor(input.race, input.stage, input.stageIds, data);
  const per = s.buildingsPerTile[Math.min(Math.max(0, input.rel), s.buildingsPerTile.length - 1)];
  const target = Math.max(1, Math.round((per ?? 1) * input.tiles.length));
  const count = new Map<string, number>();
  const placeCounted = (def: BuildingDef) => {
    if (!place(def)) return false;
    count.set(def.id, (count.get(def.id) ?? 0) + 1);
    return true;
  };
  for (const def of pool.filter((b) => b.center)) placeCounted(def);
  // El resto, por pesos con su propio azar (no mueve el del mundo).
  let open = pool.filter((b) => (count.get(b.id) ?? 0) < (b.max ?? Infinity));
  let n = 0;
  while (plan.buildings.length < target && open.length > 0) {
    const total = open.reduce((a, b) => a + b.weight, 0);
    let r = hash(n, plan.buildings.length, 0xb17d) * total;
    n++;
    const def = open.find((b) => (r -= b.weight) < 0) ?? open[open.length - 1]!;
    const placed = placeCounted(def);
    open = open.filter(
      (b) => (b !== def || placed) && (count.get(b.id) ?? 0) < (b.max ?? Infinity),
    );
  }
  if (layout.style === 'grid') plan.streets = streetsOf(cells, isUsed, block);
  const filled = settlementGround(
    { minX, minY, W, H, buildable, at },
    {
      style: layout.style,
      rel: input.rel,
      stage: input.stage,
      stageIds: input.stageIds,
      cx,
      cy,
      block,
      tiles: plan.tiles.length,
      buildings: plan.buildings,
      features: plan.features,
      streets: plan.streets,
      props: data.props ?? [],
      hash,
    },
    s,
  );
  plan.ground = filled.ground;
  plan.props = filled.props;
  return plan;
}

/** Las calles: las filas y columnas de cada `block` que quedan libres, unidas en tramos. */
function streetsOf(
  cells: Array<[number, number]>,
  isUsed: (x: number, y: number) => boolean,
  block: number,
): SubRect[] {
  const street = new Set<string>();
  for (const [x, y] of cells) {
    const onLine = ((x % block) + block) % block === 0 || ((y % block) + block) % block === 0;
    if (onLine && !isUsed(x, y)) street.add(key(x, y));
  }
  // Tramos horizontales de las filas de calle; lo que queda, en columnas.
  const out: SubRect[] = [];
  const done = new Set<string>();
  const sorted = [...street].map((k) => k.split(',').map(Number) as [number, number]);
  sorted.sort((a, b) => a[1] - b[1] || a[0] - b[0]);
  for (const [x, y] of sorted) {
    if (done.has(key(x, y))) continue;
    if (((y % block) + block) % block === 0) {
      let w = 0;
      while (street.has(key(x + w, y)) && !done.has(key(x + w, y))) done.add(key(x + w++, y));
      out.push({ x, y, w, h: 1 });
    } else {
      let h = 0;
      while (street.has(key(x, y + h)) && !done.has(key(x, y + h))) done.add(key(x, y + h++));
      out.push({ x, y, w: 1, h });
    }
  }
  return out;
}
