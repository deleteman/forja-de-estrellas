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
import type { Notable } from '../../sim/people/notables';
import type { ReactionFeed } from '../../sim/people/reactionFeed';
import { REACTIONS } from '../../sim/people/reactions';
import type { Painter, PixelCtx } from '../painter';
import { VIEW_H } from '../screen';
import { spriteSource } from '../spriteUrls';
import type { SceneFrame, SurfaceScene } from '../surfaceScene';
import { planOf, type TownsEnv } from './buildings';
import { personSprite, personSwap } from './personLook';
import { PEOPLE } from '../../sim/people/peopleData';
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
  /** La gente que el jugador cambió (vuelve con lo suyo al poblar su pueblo). */
  notables?: readonly Notable[];
  /** Año del mundo: la edad y la generación de cada uno (rules/lifespan.ts). */
  year?: number;
  /** Lo que pasa en el planeta y les llega (hito 6): se reparte a cada pueblo antes de moverse. */
  reactions?: ReactionFeed;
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
let lastShown: ReadonlyArray<{ tile: number; crowd: Crowd }> = [];

/** Las multitudes que se vieron en el último fotograma (para las escenas de prueba). */
export function shownCrowds(): ReadonlyArray<{ tile: number; crowd: Crowd }> {
  return lastShown;
}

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
      notables: pe.notables ?? [],
      year: pe.year ?? 0,
      civId: city.civId,
    });
    const night = pe.isNight(city.tile % cols);
    crowd.setNotables(pe.notables ?? []);
    crowd.setYear(pe.year ?? 0);
    crowd.setActive(quotas[n]!);
    pe.reactions?.deliver(crowd, cols, pe.time, night, scene.map.rows);
    crowd.advance(pe.time, night);
    byIndex.set(t.index, crowd);
    list.push({ tile: city.tile, crowd });
  });
  shown.set(scene, list);
  lastShown = list;
  // Las luces de noche (townLights.ts): con gente a la vista, las casas en las que hay alguien.
  towns.lit = (index) => {
    const crowd = byIndex.get(index);
    return crowd && crowd.active > 0 ? crowd.litBuildings() : null;
  };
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
    // Donde cayó alguien, su marca un rato.
    for (const f of crowd.fallen) {
      const [x, y] = crowd.paths.center(f.cell);
      out.push({
        foot: y,
        x,
        draw: (ox, oy, subPx) =>
          drawMark(
            pe.ctx,
            REACTIONS.bubbles.dead!,
            ox + x * subPx,
            oy + y * subPx,
            unit(subPx),
            pe.alpha * towns.alpha,
          ),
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
  const { ctx } = pe;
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
  ctx.fillRect(
    Math.round(cx - sw / 2),
    Math.round(foot - 1),
    sw,
    Math.max(1, Math.round(subPx / 3)),
  );
  ctx.globalAlpha = 1;
  const top = drawBody(pe, look, p, pos, cx, bottom, scale, alpha);
  const u = unit(subPx);
  const mark = personMark(p);
  let head = top - 1;
  if (mark) {
    const m = PEOPLE.marks[mark];
    drawMark(ctx, m, cx, head, u, alpha);
    head -= m.pixels.length * u + 2;
  }
  // Lo que hace por una reacción (refugiarse, rezar, enfermar...), encima de todo.
  const bubble = personBubble(p);
  if (bubble) drawMark(ctx, bubble, cx, head, u, alpha);
}

/** Lo que mide un píxel de las marcas. */
const unit = (subPx: number) => Math.max(1, Math.round(subPx / 6));

/**
 * La marca de alguien: líder, notable (guardada: el jugador la cambió o se hizo famosa), de un
 * linaje (desciende de un notable, hito 8) o nada.
 */
export function personMark(
  p: Pick<Person, 'leader' | 'notable' | 'lineage'>,
): 'leader' | 'notable' | 'lineage' | null {
  if (p.leader) return 'leader';
  if (p.notable) return 'notable';
  return p.lineage ? 'lineage' : null;
}

/** El dibujo de lo que hace por una reacción (data/reactions.json `bubbles`), si reacciona. */
export function personBubble(
  p: Pick<Person, 'reaction'>,
): { color: string; outline: string; pixels: string[] } | null {
  return p.reaction ? (REACTIONS.bubbles[p.reaction.bubble] ?? null) : null;
}

/** Una marca de píxeles con su contorno, centrada en cx y con el pie en `bottom`. */
function drawMark(
  ctx: PixelCtx,
  m: { color: string; outline: string; pixels: string[] },
  cx: number,
  bottom: number,
  u: number,
  alpha: number,
): void {
  const h = m.pixels.length;
  const w = Math.max(...m.pixels.map((r) => r.length));
  const x0 = Math.round(cx - (w * u) / 2);
  const y0 = Math.round(bottom - h * u);
  ctx.globalAlpha = alpha;
  ctx.fillStyle = m.outline;
  ctx.fillRect(x0 - 1, y0 - 1, w * u + 2, h * u + 2);
  ctx.fillStyle = m.color;
  m.pixels.forEach((row, j) => {
    for (let i = 0; i < row.length; i++)
      if (row[i] === 'x') ctx.fillRect(x0 + i * u, y0 + j * u, u, u);
  });
  ctx.globalAlpha = 1;
}

/** El cuerpo de una persona (su sprite o, sin dibujo, dos bloques); devuelve dónde acaba su cabeza. */
function drawBody(
  pe: PeopleEnv,
  look: { race: string; stage: string; color: string },
  p: Person,
  pos: { sx: number; sy: number },
  cx: number,
  bottom: number,
  scale: number,
  alpha: number,
): number {
  const { ctx, painter } = pe;
  const small = personSprite(look.race, look.stage, false);
  if (small && painter) {
    const swap = personSwap(look.race, p) ?? undefined;
    const opts = { sx: pos.sx, sy: pos.sy, flip: p.facing < 0, ...(swap ? { swap } : {}) };
    const a = spriteSource(small);
    const top = a ? bottom - a.h * scale * pos.sy : bottom;
    if (pe.frame.cw >= pe.people.detailFromCell) {
      const big = personSprite(look.race, look.stage, true);
      const b = big ? spriteSource(big) : null;
      if (big && a && b && painter.sprite(big, cx, bottom, (scale * a.h) / b.h, alpha, opts))
        return top;
    }
    if (painter.sprite(small, cx, bottom, scale, alpha, opts)) return top;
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
  return bottom - bh - hs;
}

/** La persona a la vista más cercana a (x, y) (casillas con decimales), a menos de `reach`. */
export function personNear(
  scene: SurfaceScene,
  x: number,
  y: number,
  reach: number,
): { crowd: Crowd; person: Person } | null {
  const list = shown.get(scene);
  if (!list) return null;
  const { cols } = scene.map;
  let best: { crowd: Crowd; person: Person; d: number } | null = null;
  for (const { tile, crowd } of list) {
    const ci = tile % cols;
    const cj = Math.floor(tile / cols);
    const sub = crowd.paths.plan.sub;
    for (let i = 0; i < crowd.active; i++) {
      const p = crowd.people[i]!;
      if (p.inside || p.cell < 0) continue;
      const [px, py] = crowd.paths.center(p.cell);
      const d = wrapDistance(ci + px / sub, cj + py / sub, x, y, cols);
      if (d <= Math.min(reach, 0.5) && (!best || d < best.d)) best = { crowd, person: p, d };
    }
  }
  return best && { crowd: best.crowd, person: best.person };
}

/** Tocar a alguien: quién es, su oficio y qué hace (con Mover se abre además su ficha). */
export const people: SurfaceEntity = {
  id: 'people',
  describe(scene, x, y, _time, env) {
    const found = personNear(scene, x, y, env.reach);
    if (!found) return null;
    const p = found.person;
    return `${p.name} · ${p.job.label}${p.state ? ` · ${p.state.label}` : ''}`;
  },
};
