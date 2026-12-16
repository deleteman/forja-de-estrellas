// El plano de los pueblos (fase 11, hito 2): desde la capa `towns` de rules.surface.lod, cada
// ciudad enseña sus edificios uno a uno sobre la rejilla fina (rules/settlementLayout.ts), con
// fundido. Los humanos van con sus sprites a color de art/edificios/ (sin teñir); lo que no tiene
// sprite, con el tile de Kenney teñido del color de su civilización; sin ninguno (Canvas), unos
// rectángulos. El plano solo se calcula para las ciudades que se ven y se guarda por escena.
import type { PeopleRules, SettlementRules } from '../../rules/config';
import {
  BUILDINGS,
  cityTilesOf,
  settlementLayout,
  type PlacedBuilding,
  type PlacedProp,
  type SettlementPlan,
} from '../../rules/settlementLayout';
import { LIFE_LOOK } from '../../rules/surfaceLife';
import type { Painter, PixelCtx } from '../painter';
import { KIND } from '../../rules/settlementGround';
import type { SceneFrame, SurfaceScene } from '../surfaceScene';
import { stageGround } from './townFloor';
import type { TownActor } from './people';
import type { DrawEnv, SurfaceEntity } from './types';

/** Lo que necesita el plano en un fotograma (lo da surfaceOverlay.ts con las reglas). */
export interface TownsEnv {
  /** Lo que se ve de la capa `towns` (0..1). */
  alpha: number;
  rules: SettlementRules;
  /** Etapas de rules.life.stages (ids) y las que tienen ciudades, desde Tribus. */
  stageIds: readonly string[];
  civStageIds: readonly string[];
  seed: number;
  planetId: number;
  /** Radio máximo de una ciudad en casillas (surface.life.cityRadius). */
  reach: number;
  /** Cuánto se ve ya el suelo de los pueblos horneado debajo (Pixi, desde lod.detail; 0..1). */
  baked: number;
  /**
   * Lo que se mueve dentro del plano de la ciudad `index` (los habitantes, people.ts), que se
   * dibuja entre los edificios ordenado por su pie.
   */
  actors?: (index: number, plan: SettlementPlan) => TownActor[];
  /**
   * Los edificios con alguien dentro del pueblo `index` (render/surface/people.ts), o null si no
   * hay gente a la vista: entonces las luces de noche se reparten (townLights.ts).
   */
  lit?: (index: number) => ReadonlySet<number> | null;
  /** Números de las luces de noche (rules.surface.people.lights; townLights.ts). */
  lights?: PeopleRules['lights'];
}

const plans = new WeakMap<SurfaceScene, Map<number, SettlementPlan>>();

/** El plano de la ciudad `index` de la escena (calculado una vez por escena). */
export function planOf(scene: SurfaceScene, index: number, t: TownsEnv): SettlementPlan | null {
  const city = scene.layer.cities[index];
  if (!city) return null;
  let byCity = plans.get(scene);
  if (!byCity) plans.set(scene, (byCity = new Map()));
  let plan = byCity.get(index);
  if (!plan) {
    const { map } = scene;
    const civ = scene.civs.get(city.civId);
    const rel = Math.max(0, civ?.rel ?? 0);
    const stage = t.civStageIds[Math.min(rel, t.civStageIds.length - 1)] ?? 'tribes';
    plan = settlementLayout(
      {
        tile: city.tile,
        tiles: cityTilesOf(
          scene.layer.cities,
          scene.decor.urban,
          map.cols,
          map.rows,
          index,
          t.reach,
        ),
        cols: map.cols,
        rows: map.rows,
        isLand: (k) => map.rel[k]! >= 0,
        stage,
        stageIds: t.stageIds,
        rel,
        race: civ?.race ?? '',
        seed: t.seed,
        planetId: t.planetId,
      },
      t.rules,
    );
    byCity.set(index, plan);
  }
  return plan;
}

/** Las esquinas de pantalla de la casilla central de una ciudad (también la de la vuelta). */
export function originsOf(
  tile: number,
  scene: SurfaceScene,
  f: SceneFrame,
  reach: number,
): number[][] {
  const { cols } = scene.map;
  const mapW = cols * f.cw;
  const i = tile % cols;
  const y = f.y + Math.floor(tile / cols) * f.ch;
  const margin = (reach + 1) * f.cw;
  if (y + margin < f.y - margin || y - margin > f.y + scene.map.rows * f.ch) return [];
  const out: number[][] = [];
  let x = f.x + ((((i - f.scroll) % cols) + cols) % cols) * f.cw - mapW;
  for (; x < f.x + f.width + margin; x += mapW) {
    if (x + margin >= f.x) out.push([x, y]);
  }
  return out;
}

/** Fogata (con llama que parpadea) o plaza. */
function drawFeature(
  ctx: PixelCtx,
  kind: string,
  x: number,
  y: number,
  w: number,
  h: number,
  time: number,
): void {
  if (kind === 'fire') {
    ctx.fillStyle = LIFE_LOOK.volcanoRock;
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
    const flick = Math.floor(time * 10) % 3;
    ctx.fillStyle = [LIFE_LOOK.volcanoLava, LIFE_LOOK.volcanoGlow, LIFE_LOOK.flag][flick]!;
    const fw = Math.max(1, Math.round(w / 2));
    ctx.fillRect(
      Math.round(x + w / 4),
      Math.round(y + h / 4 - flick),
      fw,
      Math.max(1, Math.round(h / 2)),
    );
    return;
  }
  ctx.fillStyle = LIFE_LOOK.road;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

/** Un edificio: su sprite, su tile teñido o, si no hay ninguno, un bloque con tejado. */
function drawBuilding(
  painter: Painter | undefined,
  ctx: PixelCtx,
  b: PlacedBuilding,
  ox: number,
  oy: number,
  subPx: number,
  scale: number,
  color: string,
  alpha: number,
  /** De cerca: la imagen de detalle y cuántas veces mide la pequeña (0: no). */
  detail: number,
): void {
  const cx = ox + (b.x + b.w / 2) * subPx;
  const bottom = oy + (b.y + b.h) * subPx;
  if (
    detail > 0 &&
    b.def.detail &&
    painter?.sprite(b.def.detail, cx, bottom, scale / detail, alpha)
  ) {
    return;
  }
  if (b.def.sprite && painter?.sprite(b.def.sprite, cx, bottom, scale, alpha)) return;
  const w = b.w * subPx;
  const name = b.def.tile?.replace(/^kenney:/, '');
  if (name && painter?.tile(name, cx - w / 2, bottom - w, w, color, alpha)) return;
  const h = b.h * subPx;
  ctx.globalAlpha = alpha;
  ctx.fillStyle = LIFE_LOOK.building;
  ctx.fillRect(
    Math.round(cx - w / 2),
    Math.round(bottom - h * 1.5),
    Math.round(w),
    Math.round(h * 1.5),
  );
  ctx.fillStyle = color;
  ctx.fillRect(
    Math.round(cx - w / 2),
    Math.round(bottom - h * 1.5),
    Math.round(w),
    Math.max(1, Math.round(h / 2)),
  );
  ctx.fillStyle = LIFE_LOOK.buildingDark;
  ctx.fillRect(
    Math.round(cx - subPx / 2),
    Math.round(bottom - subPx),
    Math.max(1, Math.round(subPx)),
    Math.max(1, Math.round(subPx)),
  );
  ctx.globalAlpha = 1;
}

/** Carpeta de los dibujos de los objetos del pueblo: `<id>.png` de buildings.json `props`. */
export const TOWN_PROPS_DIR = 'art/terreno/pueblo/objetos/';

/** La ruta del dibujo de un objeto del pueblo. */
export function townPropPath(id: string): string {
  return `${TOWN_PROPS_DIR}${id}.png`;
}

/**
 * Un objeto (árbol, pozo...): su PNG de art/terreno/pueblo/objetos/ o, mientras carga o sin
 * imágenes (Node), los puntos de su `pixels` de buildings.json (el mismo dibujo).
 */
function drawProp(
  painter: Painter | undefined,
  ctx: PixelCtx,
  p: PlacedProp,
  ox: number,
  oy: number,
  subPx: number,
  scale: number,
  alpha: number,
): void {
  const cx = ox + (p.x + p.w / 2) * subPx;
  const bottom = oy + (p.y + p.h) * subPx;
  if (painter?.sprite(townPropPath(p.prop.id), cx, bottom, scale, alpha)) return;
  const rows = p.prop.pixels;
  const px = Math.max(1, Math.round(scale));
  const x0 = Math.round(cx - ((rows[0]?.length ?? 0) * px) / 2);
  const y0 = Math.round(bottom - rows.length * px);
  ctx.globalAlpha = alpha;
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const c = p.prop.colors[row[x]!];
      if (!c) continue;
      ctx.fillStyle = c;
      ctx.fillRect(x0 + x * px, y0 + y * px, px, px);
    }
  });
  ctx.globalAlpha = 1;
}

/** Un tramo de subceldas seguidas de un mismo suelo del pueblo (fila y, desde x, `len`). */
interface FloorRun {
  x: number;
  y: number;
  len: number;
  color: string;
}

const runsOf = new WeakMap<SettlementPlan, FloorRun[]>();

/** Los tramos del suelo de un plano con el tono medio de cada suelo (la hierba no). */
export function floorRuns(plan: SettlementPlan, stageIds: readonly string[]): FloorRun[] {
  let runs = runsOf.get(plan);
  if (runs) return runs;
  runs = [];
  const g = plan.ground;
  if (g) {
    const look = stageGround(plan.stage, stageIds);
    const colorOf = (k: number): string | null =>
      k === KIND.ground || k === KIND.building
        ? look.ground.colors[1]
        : k === KIND.path
          ? look.path.colors[1]
          : k === KIND.plaza
            ? look.plaza.colors[1]
            : k === KIND.street
              ? (look.street?.colors[1] ?? look.ground.colors[1])
              : null;
    for (let cy = 0; cy < g.h; cy++) {
      let cx = 0;
      while (cx < g.w) {
        const color = colorOf(g.kind[cy * g.w + cx]!);
        let end = cx + 1;
        while (end < g.w && colorOf(g.kind[cy * g.w + end]!) === color) end++;
        if (color) runs.push({ x: g.x + cx, y: g.y + cy, len: end - cx, color });
        cx = end;
      }
    }
  }
  runsOf.set(plan, runs);
  return runs;
}

/**
 * El suelo de lejos o sin el horneado de 48 px (Canvas, mientras se funde): el color de cada casilla
 * del pueblo (tapa el icono de la ciudad) y encima el tono medio de cada suelo, subcelda a subcelda.
 */
function drawFlatGround(
  env: DrawEnv,
  t: TownsEnv,
  plan: SettlementPlan,
  ox: number,
  oy: number,
  subPx: number,
  alpha: number,
): void {
  const { ctx, frame: f, scene } = env;
  const { cols } = scene.map;
  const cell = f.cw;
  const ci = plan.tile % cols;
  const cj = Math.floor(plan.tile / cols);
  ctx.globalAlpha = alpha;
  for (const k of plan.tiles) {
    let di = (k % cols) - ci;
    if (di > cols / 2) di -= cols;
    if (di < -cols / 2) di += cols;
    const dj = Math.floor(k / cols) - cj;
    ctx.fillStyle = scene.colors[k] ?? LIFE_LOOK.urban;
    ctx.fillRect(
      Math.round(ox + di * cell),
      Math.round(oy + dj * cell),
      Math.ceil(cell),
      Math.ceil(cell),
    );
  }
  for (const r of floorRuns(plan, t.stageIds)) {
    const x0 = Math.round(ox + r.x * subPx);
    const y0 = Math.round(oy + r.y * subPx);
    ctx.fillStyle = r.color;
    ctx.fillRect(
      x0,
      y0,
      Math.max(1, Math.round(ox + (r.x + r.len) * subPx) - x0),
      Math.max(1, Math.round(oy + (r.y + 1) * subPx) - y0),
    );
  }
  for (const feat of plan.features) {
    drawFeature(
      ctx,
      feat.kind,
      ox + feat.x * subPx,
      oy + feat.y * subPx,
      feat.w * subPx,
      feat.h * subPx,
      env.time,
    );
  }
  ctx.globalAlpha = 1;
}

/** Llama de la fogata encima del suelo horneado (sus piedras ya están en él). */
function drawFlames(
  env: DrawEnv,
  plan: SettlementPlan,
  ox: number,
  oy: number,
  subPx: number,
  alpha: number,
) {
  const { ctx } = env;
  ctx.globalAlpha = alpha;
  for (const f of plan.features) {
    if (f.kind !== 'fire') continue;
    const w = f.w * subPx;
    const h = f.h * subPx;
    const x = ox + f.x * subPx;
    const y = oy + f.y * subPx;
    const flick = Math.floor(env.time * 10) % 3;
    ctx.fillStyle = [LIFE_LOOK.volcanoLava, LIFE_LOOK.volcanoGlow, LIFE_LOOK.flag][flick]!;
    ctx.fillRect(
      Math.round(x + w / 3),
      Math.round(y + h / 4 - flick),
      Math.max(1, Math.round(w / 3)),
      Math.max(1, Math.round(h / 2)),
    );
  }
  ctx.globalAlpha = 1;
}

/** Un pueblo cerca de un trozo del mapa: su plano y su casilla central. */
export interface NearTown {
  index: number;
  plan: SettlementPlan;
  ci: number;
  cj: number;
  /** Columnas de la casilla central desde la primera del trozo (con la vuelta del mapa). */
  di: number;
}

/**
 * Los pueblos cuyo plano puede caer en el trozo de `w` × `h` casillas desde (i0, j0): los que tienen
 * su casilla central a menos de `t.reach` (con la vuelta del mapa) y suelo.
 */
export function townsIn(
  scene: SurfaceScene,
  t: TownsEnv,
  i0: number,
  j0: number,
  w: number,
  h: number,
): NearTown[] {
  const { cols } = scene.map;
  const out: NearTown[] = [];
  scene.layer.cities.forEach((c, index) => {
    const ci = c.tile % cols;
    const cj = Math.floor(c.tile / cols);
    if (cj < j0 - t.reach || cj >= j0 + h + t.reach) return;
    let di = (((ci - i0) % cols) + cols) % cols;
    if (di >= cols - t.reach) di -= cols;
    if (di >= w + t.reach) return;
    const plan = planOf(scene, index, t);
    if (!plan?.ground) return;
    out.push({ index, plan, ci, cj, di });
  });
  return out;
}

/** Dibuja el plano de una ciudad con su esquina en (ox, oy). */
function drawPlan(
  env: DrawEnv,
  t: TownsEnv,
  plan: SettlementPlan,
  ox: number,
  oy: number,
  color: string,
  actors: readonly TownActor[],
): void {
  const { ctx, frame: f, painter } = env;
  const cell = f.cw;
  const subPx = cell / plan.sub;
  const a = t.alpha;
  const scale = cell / t.rules.spritePxPerTile;
  // El suelo: horneado a 48 px debajo (Pixi, `t.baked`) y, mientras no se ve entero, el liso.
  const flat = a * (1 - t.baked);
  if (flat > 0) drawFlatGround(env, t, plan, ox, oy, subPx, flat);
  if (t.baked > 0) drawFlames(env, plan, ox, oy, subPx, a * t.baked);
  // De atrás adelante: el que tiene el pie más abajo tapa al de detrás.
  const detail = cell >= t.rules.detailFromCell ? t.rules.detailFactor : 0;
  // Los que se mueven van entre los edificios: delante de los que tienen el pie más arriba.
  let n = 0;
  for (const item of depthOrder(plan)) {
    const foot = item.y + item.h;
    while (n < actors.length && actors[n]!.foot < foot) actors[n++]!.draw(ox, oy, subPx);
    if ('prop' in item) drawProp(painter, ctx, item, ox, oy, subPx, scale, a);
    else drawBuilding(painter, ctx, item, ox, oy, subPx, scale, color, a, detail);
  }
  while (n < actors.length) actors[n++]!.draw(ox, oy, subPx);
}

/** Los actores de atrás adelante (por su pie y, en la misma fila, de izquierda a derecha). */
function byFoot(list: TownActor[]): TownActor[] {
  return list.sort((a, b) => a.foot - b.foot || a.x - b.x);
}

const ordered = new WeakMap<SettlementPlan, Array<PlacedBuilding | PlacedProp>>();

/** Edificios y objetos de un plano de atrás adelante (por la fila de su pie). */
export function depthOrder(plan: SettlementPlan): Array<PlacedBuilding | PlacedProp> {
  let list = ordered.get(plan);
  if (!list) {
    list = [...plan.buildings, ...plan.props].sort((a, b) => a.y + a.h - (b.y + b.h) || a.x - b.x);
    ordered.set(plan, list);
  }
  return list;
}

export const buildings: SurfaceEntity = {
  id: 'buildings',
  layer: 'under',
  draw(env) {
    const t = env.towns;
    if (!t || t.alpha <= 0) return;
    const { scene, frame: f } = env;
    scene.layer.cities.forEach((c, index) => {
      const origins = originsOf(c.tile, scene, f, t.reach);
      if (origins.length === 0) return;
      const plan = planOf(scene, index, t);
      if (!plan) return;
      const color = scene.civs.get(c.civId)?.color ?? LIFE_LOOK.building;
      const actors = t.actors ? byFoot(t.actors(index, plan)) : [];
      for (const [ox, oy] of origins) drawPlan(env, t, plan, ox!, oy!, color, actors);
    });
  },
};

/** Una ciudad perdida que aún se ve en ruinas: su plano de antes y cuánto lleva (0..1). */
export interface Rubble {
  scene: SurfaceScene;
  index: number;
  t: number;
}

/**
 * Lo destruido deja ruinas: donde estaba cada edificio, un montón de escombros (tile de ruina de
 * buildings.json teñido, o un bloque oscuro) que se apaga poco a poco.
 */
export function drawRubble(
  p: Painter,
  f: SceneFrame,
  rubble: readonly Rubble[],
  t: TownsEnv,
): void {
  const ctx = p.pixels();
  const cell = f.cw;
  const tiles = BUILDINGS.ruin.tiles.map((r) => r.replace(/^kenney:/, ''));
  for (const r of rubble) {
    const city = r.scene.layer.cities[r.index];
    if (!city) continue;
    const plan = planOf(r.scene, r.index, t);
    if (!plan) continue;
    const subPx = cell / plan.sub;
    const alpha = t.alpha * Math.max(0, 1 - r.t);
    if (alpha <= 0) continue;
    for (const [ox, oy] of originsOf(city.tile, r.scene, f, t.reach)) {
      plan.buildings.forEach((b, n) => {
        const w = b.w * subPx;
        const x = ox! + b.x * subPx;
        const bottom = oy! + (b.y + b.h) * subPx;
        const name = tiles[n % Math.max(1, tiles.length)];
        if (name && p.tile(name, x, bottom - w, w, LIFE_LOOK.urbanDark, alpha)) return;
        ctx.globalAlpha = alpha;
        ctx.fillStyle = LIFE_LOOK.urbanDark;
        ctx.fillRect(
          Math.round(x),
          Math.round(bottom - b.h * subPx * 0.6),
          Math.round(w),
          Math.max(1, Math.round(b.h * subPx * 0.6)),
        );
        ctx.fillStyle = LIFE_LOOK.volcanoRock;
        ctx.fillRect(
          Math.round(x + w / 3),
          Math.round(bottom - b.h * subPx),
          Math.max(1, Math.round(w / 4)),
          Math.max(1, Math.round(b.h * subPx * 0.4)),
        );
        ctx.globalAlpha = 1;
      });
    }
  }
}
