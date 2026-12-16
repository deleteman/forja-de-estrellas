// Los animales de cerca (fase 11, hito 7): desde la capa `people` de rules.surface.lod, los grupos
// a la vista (sim/fauna/groups.ts) pasan de puntos a individuos de sim/fauna/wildlife.ts, con el
// tope `fauna.maxAgents` repartido desde el centro de la pantalla. Los de tierra se dibujan a
// saltos (rules/hop.ts, más alto según su `leap`); peces, ballenas y aves se deslizan ondulando
// (las aves por el aire, con la sombra en el suelo). Cada uno con su silueta de data/fauna.json
// (faunaLook.ts). Quien duerme o se agazapa se queda quieto y aplastado (las aves dormidas, posadas)
// con su marca encima (data/fauna.json `marks`), como quien huye asustado. Tocar a uno dice qué es y
// qué hace.
import type { FaunaRules, HopRules, Rules } from '../../rules/config';
import { FAUNA, glidePose, glides, type Medium, type MotionPose } from '../../rules/fauna';
import { SURFACE } from '../../rules/surface';
import { hopCycle, hopPose } from '../../rules/hop';
import { faunaGroups } from '../../sim/fauna/groups';
import { deliverScares } from '../../sim/fauna/scares';
import { RESTING } from '../../sim/fauna/states';
import type { ReactionFeed } from '../../sim/people/reactionFeed';
import { Wildlife, type Animal, type FaunaGroup } from '../../sim/fauna/wildlife';
import { peopleQuotas } from '../../sim/people/crowd';
import type { PixelCtx } from '../painter';
import { VIEW_H } from '../screen';
import type { SceneFrame, SurfaceScene } from '../surfaceScene';
import { faunaShape } from './faunaLook';
import type { SurfaceEntity } from './types';
import { wrapDistance } from './types';

/** Lo que tiene a mano quien dibuja los animales en un fotograma (lo da `faunaFrame`). */
export interface FaunaView {
  /** Lo que se ve de la capa (0..1). */
  alpha: number;
  wildlife: Wildlife;
  /** Los grupos que se ven uno a uno (sus puntos de lejos ya no se pintan). */
  shown: Set<string>;
  sub: number;
  /** Escala del dibujo: px de pantalla por píxel del dibujo (con size 1). */
  scale: number;
  hop: HopRules;
  rules: FaunaRules;
  time: number;
}

/** ¿Se pinta todavía el punto del grupo `key` (tipo:casilla)? */
export function faunaDot(view: FaunaView | undefined, key: string): boolean {
  return !view || view.alpha < 0.5 || !view.shown.has(key);
}

/** Lo que pide `faunaFrame`. */
export interface FaunaFrameInput {
  scene: SurfaceScene;
  frame: SceneFrame;
  rules: Rules;
  seed: number;
  planetId: number;
  alpha: number;
  time: number;
  /** Dónde es de noche (columna de casilla): duermen a su hora. */
  isNight?: (col: number) => boolean;
  /** Lo que pasa en el planeta (volcán, meteorito, fogonazo): los asusta. */
  reactions?: ReactionFeed;
}

const groupsOf = new WeakMap<SurfaceScene, FaunaGroup[]>();
const wildOf = new WeakMap<SurfaceScene, Wildlife>();
/** Las escenas cuyos animales se vieron en el último fotograma (para el toque). */
const showing = new WeakSet<SurfaceScene>();

/** Los animales ya no se ven (la capa se ha apagado al alejarse): el toque no los encuentra. */
export function faunaOff(scene: SurfaceScene): void {
  showing.delete(scene);
}

/** Por dónde puede ir cada medio en la casilla k (el agua es lo que está bajo el mar). */
function walker(scene: SurfaceScene) {
  const { map } = scene;
  return (k: number, on: Medium): boolean => {
    if (on === 'air') return true;
    const sea = map.rel[k]! < 0;
    return on === 'water' ? sea : !sea;
  };
}

/** Los grupos de la escena (una vez por escena). */
function sceneGroups(o: FaunaFrameInput): FaunaGroup[] {
  let list = groupsOf.get(o.scene);
  if (list) return list;
  const { scene, rules } = o;
  const stageIds = rules.life.stages.map((s) => s.id);
  const civFrom = Math.max(0, stageIds.indexOf(rules.life.civFrom));
  const radii = rules.surface.life.cityRadius;
  let stage = stageIds.indexOf('complex');
  const towns = scene.layer.cities.map((c) => {
    const rel = scene.civs.get(c.civId)?.rel ?? 0;
    stage = Math.max(stage, civFrom + rel);
    return {
      tile: c.tile,
      stage: civFrom + rel,
      radius: radii[Math.min(rel, radii.length - 1)] ?? 1,
    };
  });
  list = faunaGroups({
    cols: scene.map.cols,
    rows: scene.map.rows,
    biome: scene.map.biome,
    growth: scene.layer.growth,
    biomes: SURFACE.biomes,
    decor: scene.decor,
    towns,
    stage,
    stageIds,
    abilities: rules.life.abilities,
    fauna: rules.surface.fauna,
    seed: o.seed,
    planetId: o.planetId,
    walkable: walker(scene),
  });
  groupsOf.set(scene, list);
  return list;
}

/**
 * Los animales de este fotograma: reparte el tope entre los grupos a la vista (el más cercano al
 * centro primero), avanza su sim hasta ahora y dice qué grupos se ven uno a uno.
 */
export function faunaFrame(o: FaunaFrameInput): FaunaView {
  const { scene, frame: f, rules } = o;
  const { cols, rows } = scene.map;
  const fauna = rules.surface.fauna;
  const sub = rules.surface.settlement.sub;
  let wild = wildOf.get(scene);
  if (!wild) {
    wild = new Wildlife({
      cols,
      rows,
      sub,
      seed: o.seed,
      planetId: o.planetId,
      fauna,
      hop: rules.surface.hop,
      surface: rules.surface,
      walkable: walker(scene),
    });
    wildOf.set(scene, wild);
  }
  // Lo que se ve, en casillas, más lo que se aleja un grupo de su sitio.
  const viewCx = f.scroll + (f.width / 2 - f.x) / f.cw;
  const viewCy = (VIEW_H / 2 - f.y) / f.ch;
  const margin = fauna.roam + fauna.predatorOffset + fauna.migrateTiles;
  const halfW = f.width / 2 / f.cw + margin;
  const halfH = VIEW_H / 2 / f.ch + margin;
  const near: Array<{ group: FaunaGroup; want: number; distance: number }> = [];
  for (const group of sceneGroups(o)) {
    const ci = (group.tile % cols) + 0.5;
    const cj = Math.floor(group.tile / cols) + 0.5;
    let dx = Math.abs(ci - viewCx) % cols;
    if (dx > cols / 2) dx = cols - dx;
    if (dx > halfW || Math.abs(cj - viewCy) > halfH) continue;
    near.push({
      group,
      want: group.size + group.predators,
      distance: wrapDistance(ci, cj, viewCx, viewCy, cols),
    });
  }
  const quotas = peopleQuotas(near, fauna.maxAgents);
  const list = near.map((n, i) => ({ group: n.group, count: quotas[i]! }));
  wild.setActive(list);
  if (o.isNight) wild.setNight(o.isNight);
  if (o.reactions) deliverScares(o.reactions, wild);
  wild.advance(o.time);
  showing.add(scene);
  const shown = new Set(list.filter((x) => x.count > 0).map((x) => x.group.key));
  return {
    alpha: o.alpha,
    wildlife: wild,
    shown,
    sub,
    scale: f.cw / rules.surface.settlement.spritePxPerTile,
    hop: rules.surface.hop,
    rules: fauna,
    time: o.time,
  };
}

/**
 * Dónde está un animal (subceldas del mundo), cuánto se eleva y su forma: los de tierra, a mitad de
 * salto (rules/hop.ts, más alto según su `leap`); los del agua y el aire, deslizándose y ondulando
 * (rules/fauna.ts `glidePose`).
 */
export function animalAt(
  a: Animal,
  time: number,
  hop: HopRules,
  W: number,
  f: FaunaRules,
): MotionPose {
  // Dormido o agazapado: quieto y aplastado (un ave dormida se ha posado; agazapada sigue volando).
  if (!a.hop && (a.state === 'sleep' || (RESTING.has(a.state) && a.species.on !== 'air'))) {
    return { x: a.x, y: a.y, lift: 0, sx: 1 + f.restSquash, sy: 1 - f.restSquash };
  }
  let dx = a.hop ? a.x - a.hop.fx : 0;
  if (dx > W / 2) dx -= W;
  if (dx < -W / 2) dx += W;
  if (glides(a.species)) {
    const from = a.hop ? { x: a.x - dx, y: a.hop.fy, start: a.hop.start } : null;
    const phase = (a.seed % 997) / 997;
    const air = a.species.on === 'air';
    return glidePose(from, a, time, hopCycle(hop), phase, air, a.facing, f);
  }
  if (!a.hop) return { x: a.x, y: a.y, lift: 0, sx: 1, sy: 1 };
  const pose = hopPose(time - a.hop.start, hop);
  return {
    x: a.hop.fx + dx * pose.along,
    y: a.hop.fy + (a.y - a.hop.fy) * pose.along,
    lift: pose.lift * a.species.leap,
    sx: pose.sx,
    sy: pose.sy,
  };
}

/** Las columnas de pantalla donde cae x (casillas con decimales; varias si el mapa da la vuelta). */
function screenXs(f: SceneFrame, cols: number, x: number, out: number[]): number[] {
  out.length = 0;
  const mapW = cols * f.cw;
  const margin = f.cw * 2;
  const base = f.x + ((((x - f.scroll) % cols) + cols) % cols) * f.cw;
  for (let px = base - mapW; px < f.x + f.width + margin; px += mapW) {
    if (px > f.x - margin) out.push(px);
  }
  return out;
}

/** El dibujo de una especie con su pie en (cx, bottom), estirado sx × sy y volteado si mira a la izquierda. */
function drawShape(
  ctx: PixelCtx,
  a: Animal,
  cx: number,
  bottom: number,
  u: number,
  sx: number,
  sy: number,
): void {
  const shape = faunaShape(a.species);
  const uw = u * sx;
  const uh = u * sy;
  const left = cx - (shape.w * uw) / 2;
  const top = bottom - shape.h * uh;
  const flip = a.facing < 0;
  for (const r of shape.runs) {
    const i0 = flip ? shape.w - r.x - r.w : r.x;
    const x0 = Math.round(left + i0 * uw);
    const x1 = Math.round(left + (i0 + r.w) * uw);
    const y0 = Math.round(top + r.y * uh);
    const y1 = Math.round(top + (r.y + 1) * uh);
    if (x1 <= x0 || y1 <= y0) continue;
    ctx.fillStyle = r.color;
    ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
  }
}

const xs: number[] = [];

export const fauna: SurfaceEntity = {
  id: 'fauna',
  layer: 'under',
  draw(env) {
    const view = env.fauna;
    if (!view || view.alpha <= 0) return;
    const { ctx, frame: f, scene } = env;
    const { cols } = scene.map;
    const wild = view.wildlife;
    const subPx = f.cw / view.sub;
    // Los de más abajo tapan a los de más arriba.
    const list = wild.animals
      .filter((a) => a.x >= 0)
      .map((a) => ({ a, p: animalAt(a, view.time, view.hop, wild.W, view.rules) }))
      .sort((p, q) => p.p.y - q.p.y);
    ctx.globalAlpha = view.alpha;
    for (const { a, p } of list) {
      const foot = f.y + (p.y / view.sub) * f.ch + subPx / 2;
      if (foot < -f.ch || foot - f.ch * 2 > VIEW_H) continue;
      const u = view.scale * a.species.size;
      const sw = Math.max(1, Math.round(faunaShape(a.species).w * u * 0.6));
      for (const sxp of screenXs(f, cols, (p.x + 0.5) / view.sub, xs)) {
        // La sombra se queda en el suelo.
        ctx.globalAlpha = view.alpha * view.rules.shadowAlpha;
        ctx.fillStyle = '#000000';
        ctx.fillRect(
          Math.round(sxp - sw / 2),
          Math.round(foot - 1),
          sw,
          Math.max(1, Math.round(subPx / 3)),
        );
        ctx.globalAlpha = view.alpha;
        const bottom = foot - p.lift * subPx;
        drawShape(ctx, a, sxp, bottom, u, p.sx, p.sy);
        const mark = animalMark(a);
        if (mark) {
          const top = bottom - faunaShape(a.species).h * u * p.sy;
          drawPixels(ctx, FAUNA.marks[mark], sxp, top - 2, Math.max(1, Math.round(subPx / 6)));
        }
      }
    }
    // Donde un depredador atrapó a su presa, una marca un rato.
    const m = FAUNA.caught;
    const mu = Math.max(1, Math.round(subPx / 6));
    for (const mark of wild.marks) {
      const bottom = f.y + (mark.y / view.sub) * f.ch;
      for (const sxp of screenXs(f, cols, (mark.x + 0.5) / view.sub, xs))
        drawPixels(ctx, m, sxp, bottom, mu);
    }
    ctx.globalAlpha = 1;
  },
  describe(scene, x, y, _time, env) {
    const found = animalNear(scene, x, y, env.reach);
    if (!found) return null;
    return `${found.species.label} · ${stateLabel(found)}`;
  },
};

/** La marca de un animal: dormido o asustado (huyendo o agazapado por un susto), o nada. */
export function animalMark(a: Pick<Animal, 'state'>): 'asleep' | 'scared' | null {
  if (a.state === 'sleep') return 'asleep';
  return a.state === 'panic' || a.state === 'cower' ? 'scared' : null;
}

/** Una marca de píxeles con su contorno, centrada en cx y con el pie en `bottom`. */
function drawPixels(
  ctx: PixelCtx,
  m: { color: string; outline: string; pixels: string[] },
  cx: number,
  bottom: number,
  u: number,
): void {
  const w = Math.max(...m.pixels.map((r) => r.length));
  const h = m.pixels.length;
  const x0 = Math.round(cx - (w * u) / 2);
  const y0 = Math.round(bottom - h * u);
  ctx.fillStyle = m.outline;
  ctx.fillRect(x0 - 1, y0 - 1, w * u + 2, h * u + 2);
  ctx.fillStyle = m.color;
  m.pixels.forEach((row, j) => {
    for (let i = 0; i < row.length; i++)
      if (row[i] === 'x') ctx.fillRect(x0 + i * u, y0 + j * u, u, u);
  });
}

/** Cómo se dice lo que hace un animal (lo de su especie o lo de data/fauna.json `states`). */
export function stateLabel(a: Pick<Animal, 'species' | 'state'>): string {
  return a.species.labels?.[a.state] ?? FAUNA.states[a.state] ?? a.state;
}

/** El animal a la vista más cercano a (x, y) (casillas con decimales), a menos de `reach`. */
export function animalNear(
  scene: SurfaceScene,
  x: number,
  y: number,
  reach: number,
): Animal | null {
  const wild = wildOf.get(scene);
  if (!wild || !showing.has(scene)) return null;
  const sub = wild.W / scene.map.cols;
  let best: Animal | null = null;
  let bd = Math.min(reach, 0.5);
  for (const a of wild.animals) {
    if (a.x < 0) continue;
    const d = wrapDistance((a.x + 0.5) / sub, (a.y + 0.5) / sub, x, y, scene.map.cols);
    if (d <= bd) {
      bd = d;
      best = a;
    }
  }
  return best;
}
