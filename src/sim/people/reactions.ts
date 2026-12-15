// Reacciones de la gente de los pueblos (fase 11, hito 6; anexo 2 §6): cada cosa que pasa en su
// planeta (volcán, meteorito, clima, plaga, guerra, noche, eclipse, fogonazo) es una entrada de
// data/reactions.json. Aquí, lo puro: qué reacción es un evento, a qué pueblos llega, qué hace cada
// persona (la primera opción de `do` que sale, con las ganas de sus rasgos) y, con `hit`, lo que le
// pasa a su hora a quien sigue al aire libre (el fogonazo: muerte, enfermedad o un rasgo nuevo por
// `flareEffect`). Lo que vive cada una queda en su historia; quien sobrevive al aire libre a un
// fogonazo se hace famosa (notable). Una reacción nueva es una entrada en esa tabla.
import reactionsJson from '../../../data/reactions.json';
import { flareEffect, hasAbility, type Ability } from '../../rules/civs';
import type { Rules } from '../../rules/config';
import { stageIndex } from '../../rules/life';
import { hashSeed } from '../../rules/names';
import { reactWeight, traitOf, withTrait } from '../../rules/traits';
import type { SimEvent } from '../events';
import type { World } from '../state';
import { keepNotable } from './actions';
import type { Crowd, Person } from './crowd';
import { addHistory, findNotable } from './notables';
import type { PlaceKind } from './peopleData';

export interface ResponseDef {
  label: string;
  /** Lo que dirá su historia («se refugió»). */
  did: string;
  at?: PlaceKind;
  bubble: string;
  /** Lo que suma a cada necesidad al empezar. */
  needs?: Record<string, number>;
}

export interface BubbleDef {
  color: string;
  outline: string;
  pixels: string[];
}

export interface ReactionOption {
  response: string;
  chance: number;
  /** Solo si la etapa del pueblo ya sabe hacerlo (life.abilities). */
  ability?: string;
}

export type ReactionScope = 'planet' | 'star' | 'civ' | 'night';

export interface ReactionHit {
  seconds: number;
  /** De dónde sale lo que le pasa a cada una (`flare`: flareEffect con stars.flare). */
  by: 'flare';
  /** Lo que da flareEffect → die, sick, trait:<id> o none. */
  outcomes: Record<string, string>;
  texts: Record<'die' | 'sick' | 'trait' | 'none', string>;
}

export interface SkyDef {
  kind: 'aurora';
  seconds: number;
  /** Segundos en entrar y en irse. */
  fadeIn: number;
  fadeOut: number;
  colors: string[];
  alpha: number;
}

export interface ReactionDef {
  id: string;
  label: string;
  events: string[];
  /** Condiciones sobre el evento: un valor igual o { min, max }. */
  when?: Record<string, unknown>;
  scope: ReactionScope;
  /** Solo los pueblos a estas casillas o menos del sitio del evento (si lo trae). */
  reachTiles?: number;
  /** Con scope civ: los campos del evento con las civilizaciones a las que llega. */
  civFields?: string[];
  seconds: number;
  do: ReactionOption[];
  /** Quien la vive puede enfermar (la plaga). */
  sickChance?: number;
  /** Lo que pasó: la historia de quien hizo algo dice «<history>: <did>». */
  history: string;
  hit?: ReactionHit;
  sky?: SkyDef;
}

export interface ReactionsData {
  sick: { seconds: number; label: string; did: string; bubble: string };
  fallenSeconds: number;
  responses: Record<string, ResponseDef>;
  bubbles: Record<string, BubbleDef>;
  reactions: ReactionDef[];
}

export const REACTIONS = reactionsJson as unknown as ReactionsData;

/** ¿Cumple el evento la condición `when` de una reacción? */
function meets(e: SimEvent, when: Record<string, unknown> | undefined): boolean {
  if (!when) return true;
  return Object.entries(when).every(([k, want]) => {
    const v = e[k];
    if (want && typeof want === 'object') {
      const { min, max } = want as { min?: number; max?: number };
      if (typeof v !== 'number') return false;
      return (min === undefined || v >= min) && (max === undefined || v <= max);
    }
    return v === want;
  });
}

/** La reacción que provoca este evento (la primera de la tabla), si alguna. */
export function reactionFor(e: SimEvent, data: ReactionsData = REACTIONS): ReactionDef | undefined {
  return data.reactions.find((r) => r.events.includes(e.type) && meets(e, r.when));
}

/** La reacción de una clase de alcance (la noche). */
export function reactionOfScope(
  scope: ReactionScope,
  data: ReactionsData = REACTIONS,
): ReactionDef | undefined {
  return data.reactions.find((r) => r.scope === scope);
}

/** A quién llega una reacción: planetas (null = cualquiera), civilizaciones y la casilla del evento. */
export interface ReactionReach {
  planets: number[] | null;
  civs: number[] | null;
  tile: number | null;
}

const num = (v: unknown): number | null => (typeof v === 'number' ? v : null);

/** Los planetas y lunas de una estrella a `radiusAU` o menos (los que alcanza su fogonazo). */
function starPlanets(world: World, starId: number, radiusAU: number): number[] {
  const out: number[] = [];
  for (const p of [...world.planets, ...world.moons])
    if (p.hostId === starId && p.distance <= radiusAU) out.push(p.id);
  return out;
}

/** A quién llega `r` por el evento `e`. */
export function reachOf(r: ReactionDef, e: SimEvent, world: World): ReactionReach {
  const tile = num(e.tile);
  switch (r.scope) {
    case 'star':
      return {
        planets: starPlanets(world, num(e.id) ?? -1, num(e.radiusAU) ?? 0),
        civs: null,
        tile,
      };
    case 'civ': {
      const civs = (r.civFields ?? []).map((f) => num(e[f])).filter((v): v is number => v !== null);
      return { planets: null, civs, tile };
    }
    default:
      return { planets: [num(e.id) ?? -1], civs: null, tile };
  }
}

/** Distancia en casillas entre dos casillas de un mapa que da la vuelta a lo ancho. */
function tileDistance(a: number, b: number, cols: number): number {
  let dx = Math.abs((a % cols) - (b % cols));
  if (dx > cols / 2) dx = cols - dx;
  const dy = Math.abs(Math.floor(a / cols) - Math.floor(b / cols));
  return Math.hypot(dx, dy);
}

/** ¿Llega a este pueblo? */
export function reachesCrowd(
  r: ReactionDef,
  reach: ReactionReach,
  crowd: Pick<Crowd, 'planetId' | 'tile' | 'civId'>,
  cols: number,
): boolean {
  if (reach.planets && !reach.planets.includes(crowd.planetId)) return false;
  if (reach.civs && (crowd.civId === undefined || !reach.civs.includes(crowd.civId))) return false;
  if (r.reachTiles !== undefined && reach.tile !== null)
    return tileDistance(reach.tile, crowd.tile, cols) <= r.reachTiles;
  return true;
}

/** ¿Sabe ya la etapa `stage` hacer `ability`? */
function stageCan(stage: string, ability: string | undefined, rules: Rules): boolean {
  if (!ability) return true;
  if (!(ability in rules.life.abilities)) return false;
  return hasAbility(stageIndex(stage, rules), ability as Ability, rules);
}

/** Un número 0..1 propio de una persona y una reacción (no mueve ningún otro azar). */
function roll(p: Person, salt: number, n: number): number {
  return hashSeed(p.seed, p.choices, salt, n) / 4294967296;
}

/** Qué hace alguien: la primera opción de `do` que sale (o nada). */
export function pickResponse(
  r: ReactionDef,
  p: Person,
  stage: string,
  rules: Rules,
  salt: number,
): string | null {
  for (let n = 0; n < r.do.length; n++) {
    const o = r.do[n]!;
    if (!stageCan(stage, o.ability, rules)) continue;
    if (roll(p, salt, n) < o.chance * reactWeight(p.traits, o.response)) return o.response;
  }
  return null;
}

/** Lo que hace falta para repartir una reacción a un pueblo. */
export interface ReactContext {
  world: World;
  rules: Rules;
  data?: ReactionsData;
}

/** Apunta una línea en su historia y, si es notable (o pasa a serlo), la guarda. */
function remember(ctx: ReactContext, crowd: Crowd, p: Person, text: string, famous = false): void {
  // Lo que se repite (rezar cada noche) no llena la historia: la última línea igual cambia de año.
  const last = p.history.at(-1);
  if (last?.text === text) last.year = crowd.year;
  else addHistory(p.history, { year: crowd.year, text }, crowd.rules.historyMax);
  const kept = findNotable(ctx.world.notables, crowd.planetId, crowd.tile, p.index, p.gen, p.heir);
  if (kept || famous) {
    keepNotable(ctx.world, crowd, p);
    p.notable = true;
  }
}

/** Empieza a hacer `response` hasta `until`. */
function startResponse(
  crowd: Crowd,
  p: Person,
  r: ReactionDef,
  response: string,
  until: number,
  data: ReactionsData,
): void {
  const def = data.responses[response];
  if (!def) return;
  p.reaction = {
    id: r.id,
    response,
    label: def.label,
    ...(def.at ? { at: def.at } : {}),
    bubble: def.bubble,
    until,
  };
  for (const [k, v] of Object.entries(def.needs ?? {}))
    if (k in p.needs) p.needs[k] = Math.min(1, p.needs[k]! + v);
  crowd.force(p);
}

/** Cae enferma hasta `t + sick.seconds`: se va a casa con su dibujo encima. */
function fallSick(crowd: Crowd, p: Person, r: ReactionDef, t: number, data: ReactionsData): void {
  const s = data.sick;
  p.reaction = {
    id: r.id,
    response: 'sick',
    label: s.label,
    at: 'home',
    bubble: s.bubble,
    until: t + s.seconds,
  };
  crowd.force(p);
}

/** La línea de la historia de quien hizo `did` por la reacción `r`. */
export function reactionLine(r: ReactionDef, did: string): string {
  return `${r.history}: ${did}`;
}

/**
 * Reparte la reacción `r` a la gente que se ve de un pueblo en el momento `t` (segundos de la
 * vista): cada una hace lo suyo o puede enfermar, y quien hace algo lo apunta en su historia (quien
 * no hace nada, ni dibujo ni línea). Con `hit`, el golpe
 * llega a `start + hit.seconds` (`start`: cuando llegó el evento, igual para todos los pueblos).
 */
export function applyReaction(
  ctx: ReactContext,
  crowd: Crowd,
  r: ReactionDef,
  t: number,
  start = t,
): void {
  const data = ctx.data ?? REACTIONS;
  const salt = hashSeed(r.id.length, ...[...r.id].map((c) => c.charCodeAt(0)));
  for (let i = 0; i < crowd.active; i++) {
    const p = crowd.people[i]!;
    const response = pickResponse(r, p, crowd.stage, ctx.rules, salt);
    const def = response ? data.responses[response] : undefined;
    if (response && def) {
      startResponse(crowd, p, r, response, start + r.seconds, data);
      remember(ctx, crowd, p, reactionLine(r, def.did));
    }
    if (r.sickChance && roll(p, salt, 0x51c) < r.sickChance) {
      fallSick(crowd, p, r, t, data);
      remember(ctx, crowd, p, reactionLine(r, data.sick.did));
    }
  }
  const hit = r.hit;
  if (hit) crowd.schedule(start + hit.seconds, (at) => strike(ctx, crowd, r, hit, at, salt));
}

/** El golpe: a quien sigue al aire libre le pasa lo que diga su tirada. */
function strike(
  ctx: ReactContext,
  crowd: Crowd,
  r: ReactionDef,
  hit: ReactionHit,
  t: number,
  salt: number,
): void {
  const data = ctx.data ?? REACTIONS;
  // Copia: quien muere deja su sitio a su heredera, que no recibe este golpe.
  const out = crowd.people.slice(0, crowd.active).filter((p) => !p.inside && p.cell >= 0);
  for (const p of out) {
    const effect = flareEffect(roll(p, salt, 0xf1a2e), ctx.rules);
    const what = hit.outcomes[effect] ?? 'none';
    if (what === 'die') {
      remember(ctx, crowd, p, hit.texts.die, true);
      const n = findNotable(ctx.world.notables, crowd.planetId, crowd.tile, p.index, p.gen, p.heir);
      if (n) n.died = crowd.year;
      crowd.setNotables(ctx.world.notables);
      crowd.kill(p, t, data.fallenSeconds);
    } else if (what === 'sick') {
      remember(ctx, crowd, p, hit.texts.sick, true);
      fallSick(crowd, p, r, t, data);
    } else if (what.startsWith('trait:') && traitOf(what.slice(6))) {
      const id = what.slice(6);
      p.traits = withTrait(p.traits, id);
      remember(ctx, crowd, p, hit.texts.trait.replace('{trait}', traitOf(id)!.label), true);
    } else {
      remember(ctx, crowd, p, hit.texts.none, true);
    }
  }
}
