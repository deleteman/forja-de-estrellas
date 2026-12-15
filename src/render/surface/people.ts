// Los habitantes a la vista (fase 11, hito 4): desde la capa `people` de rules.surface.lod, cada
// pueblo a la vista tiene su multitud (sim/people/crowd.ts) con el tope `people.maxAgents` repartido
// desde el centro de la pantalla. Cada persona se dibuja a saltos (rules/hop.ts: parábola, aplastada
// al caer y estirada en el aire) con su sprite de art/personajes/ y sus colores, o con dos bloques
// si su raza aún no tiene dibujo. Se dibujan dentro del plano (buildings.ts, `TownsEnv.actors`)
// ordenadas con los edificios por la fila de su pie. Tocar a alguien dice quién es y qué hace.
import type { HopRules, PeopleRules } from '../../rules/config';
import { hopPose } from '../../rules/hop';
import type { SettlementPlan } from '../../rules/settlementLayout';
import { crowdOf, peopleQuotas, townWants, type Crowd, type Person } from '../../sim/people/crowd';
import type { Painter, PixelCtx } from '../painter';
import { VIEW_H } from '../screen';
import { spriteSource } from '../spriteUrls';
import type { SceneFrame, SurfaceScene } from '../surfaceScene';
import { planOf, type TownsEnv } from './buildings';
import { personSprite, personSwap } from './personLook';
import type { SurfaceEntity } from './types';
import { wrapDistance } from './types';

/** Algo que se dibuja dentro del plano de un pueblo, ordenado con los edificios por su pie. */
export interface TownActor {
  /** Fila del pie en subceldas del plano (la de un edificio es y + h). */
  foot: number;
  x: number;
  draw(ox: number, oy: number, subPx: number): void;
}

/** Lo que necesitan los habitantes en un fotograma (lo da surfaceOverlay.ts). */
export interface PeopleEnv {
  /** Lo que se ve de la capa `people` (0..1). */
  alpha: number;
  people: PeopleRules;
  hop: HopRules;
  /** Reloj de la vista (segundos; se para en pausa). */
  time: number;
  isNight(col: number): boolean;
  painter?: Painter;
  ctx: PixelCtx;
  scene: SurfaceScene;
  frame: SceneFrame;
}

/** Los pueblos con gente a la vista en el último fotograma de cada escena (para el toque). */
const shown = new WeakMap<SurfaceScene, Array<{ tile: number; crowd: Crowd }>>();

/**
 * Los actores de cada pueblo en este fotograma: reparte el tope entre los pueblos a la vista (el
 * más cercano al centro primero), avanza su sim hasta ahora y da una función por pueblo.
 */
export function peopleActors(
  pe: PeopleEnv,
  towns: TownsEnv,
): (index: number, plan: SettlementPlan) => TownActor[] {
  const { scene, frame: f } = pe;
  const { cols } = scene.map;
  // Lo que se ve, en casillas: centro de la pantalla y media pantalla más lo que mide un pueblo.
  const viewCx = f.scroll + (f.width / 2 - f.x) / f.cw;
  const viewCy = (VIEW_H / 2 - f.y) / f.ch;
  const halfW = f.width / 2 / f.cw + towns.reach;
  const halfH = VIEW_H / 2 / f.ch + towns.reach;
  const near: Array<{ index: number; plan: SettlementPlan; want: number; distance: number }> = [];
  scene.layer.cities.forEach((c, index) => {
    const ci = (c.tile % cols) + 0.5;
    const cj = Math.floor(c.tile / cols) + 0.5;
    let dx = Math.abs(ci - viewCx) % cols;
    if (dx > cols / 2) dx = cols - dx;
    const dy = Math.abs(cj - viewCy);
    if (dx > halfW || dy > halfH) return;
    const plan = planOf(scene, index, towns);
    if (!plan?.ground) return;
    near.push({
      index,
      plan,
      want: townWants(plan, pe.people),
      distance: wrapDistance(ci, cj, viewCx, viewCy, cols),
    });
  });
  const quotas = peopleQuotas(near, pe.people.maxAgents);
  const byIndex = new Map<number, Crowd>();
  const list: Array<{ tile: number; crowd: Crowd }> = [];
  near.forEach((t, n) => {
    const city = scene.layer.cities[t.index]!;
    const civ = scene.civs.get(city.civId);
    const crowd = crowdOf({
      plan: t.plan,
      seed: towns.seed,
      planetId: towns.planetId,
      race: civ?.race ?? '',
      stage: t.plan.stage,
      people: pe.people,
      hop: pe.hop,
    });
    crowd.setActive(quotas[n]!);
    crowd.advance(pe.time, pe.isNight(city.tile % cols));
    byIndex.set(t.index, crowd);
    list.push({ tile: city.tile, crowd });
  });
  shown.set(scene, list);
  return (index) => {
    const crowd = byIndex.get(index);
    if (!crowd) return [];
    const city = scene.layer.cities[index]!;
    const civ = scene.civs.get(city.civId);
    const look = { race: civ?.race ?? '', stage: crowd.paths.plan.stage, color: civ?.color ?? '' };
    const out: TownActor[] = [];
    for (let i = 0; i < crowd.active; i++) {
      const p = crowd.people[i]!;
      if (p.inside || p.cell < 0) continue;
      const pos = personAt(crowd, p, pe.time, pe.hop);
      out.push({
        foot: pos.y,
        x: pos.x,
        draw: (ox, oy, subPx) => drawPerson(pe, towns, look, p, pos, ox, oy, subPx),
      });
    }
    return out;
  };
}

/** Dónde está una persona en subceldas del plano, cuánto se eleva y su forma (a mitad de salto). */
export function personAt(
  crowd: Crowd,
  p: Person,
  time: number,
  hop: HopRules,
): { x: number; y: number; lift: number; sx: number; sy: number } {
  const [tx, ty] = crowd.paths.center(p.cell);
  if (!p.hop) return { x: tx, y: ty, lift: 0, sx: 1, sy: 1 };
  const [fx, fy] = crowd.paths.center(p.hop.from);
  const pose = hopPose(time - p.hop.start, hop);
  return {
    x: fx + (tx - fx) * pose.along,
    y: fy + (ty - fy) * pose.along,
    lift: pose.lift,
    sx: pose.sx,
    sy: pose.sy,
  };
}

function drawPerson(
  pe: PeopleEnv,
  towns: TownsEnv,
  look: { race: string; stage: string; color: string },
  p: Person,
  pos: { x: number; y: number; lift: number; sx: number; sy: number },
  ox: number,
  oy: number,
  subPx: number,
): void {
  const { ctx, painter } = pe;
  const alpha = pe.alpha * towns.alpha;
  if (alpha <= 0) return;
  const cx = ox + pos.x * subPx;
  const foot = oy + pos.y * subPx;
  const bottom = foot - pos.lift * subPx;
  // Cada uno a su altura (races.json): un gris mide 0,55-0,75 de un humano alto.
  const scale = (pe.frame.cw / towns.rules.spritePxPerTile) * p.height;
  // La sombra se queda en el suelo y se achica al subir.
  const high = pe.hop.height > 0 ? pos.lift / pe.hop.height : 0;
  const sw = Math.max(1, Math.round(subPx * 1.4 * (1 - high * 0.4)));
  ctx.globalAlpha = alpha * pe.people.shadowAlpha;
  ctx.fillStyle = '#000000';
  ctx.fillRect(Math.round(cx - sw / 2), Math.round(foot - 1), sw, Math.max(1, Math.round(subPx / 3)));
  ctx.globalAlpha = 1;
  const small = personSprite(look.race, look.stage, false);
  if (small && painter) {
    const swap = personSwap(look.race, p) ?? undefined;
    const opts = { sx: pos.sx, sy: pos.sy, flip: p.facing < 0, ...(swap ? { swap } : {}) };
    if (pe.frame.cw >= pe.people.detailFromCell) {
      const big = personSprite(look.race, look.stage, true);
      const a = spriteSource(small);
      const b = big ? spriteSource(big) : null;
      if (big && a && b && painter.sprite(big, cx, bottom, (scale * a.h) / b.h, alpha, opts)) return;
    }
    if (painter.sprite(small, cx, bottom, scale, alpha, opts)) return;
  }
  // Sin dibujo: cuerpo del color de su civilización y cabeza de su piel.
  const u = Math.max(1, scale);
  const bw = Math.max(1, Math.round(6 * u * pos.sx));
  const bh = Math.max(1, Math.round(7 * u * pos.sy));
  const hs = Math.max(1, Math.round(5 * u * pos.sx));
  ctx.globalAlpha = alpha;
  ctx.fillStyle = look.color || '#806040';
  ctx.fillRect(Math.round(cx - bw / 2), Math.round(bottom - bh), bw, bh);
  ctx.fillStyle = p.skin;
  ctx.fillRect(Math.round(cx - hs / 2), Math.round(bottom - bh - hs), hs, hs);
  ctx.globalAlpha = 1;
}

/** Tocar a alguien: quién es, su oficio y qué hace (la ficha entera llega con el hito 5). */
export const people: SurfaceEntity = {
  id: 'people',
  describe(scene, x, y, time, env) {
    const list = shown.get(scene);
    if (!list) return null;
    const { cols } = scene.map;
    let best: { p: Person; d: number } | null = null;
    for (const { tile, crowd } of list) {
      const ci = tile % cols;
      const cj = Math.floor(tile / cols);
      const sub = crowd.paths.plan.sub;
      for (let i = 0; i < crowd.active; i++) {
        const p = crowd.people[i]!;
        if (p.inside || p.cell < 0) continue;
        const [px, py] = crowd.paths.center(p.cell);
        const d = wrapDistance(ci + px / sub, cj + py / sub, x, y, cols);
        if (d <= Math.min(env.reach, 0.5) && (!best || d < best.d)) best = { p, d };
      }
    }
    if (!best) return null;
    const { p } = best;
    void time;
    return `${p.name} · ${p.job.label}${p.state ? ` · ${p.state.label}` : ''}`;
  },
};
