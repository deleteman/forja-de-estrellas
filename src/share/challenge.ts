// Retos (sección 12 del GDD): un escenario con objetivo, restricciones y tres medallas según los
// millones de años que se tarda. Puro: el juego le pasa los eventos y el estado y esto dice si el
// reto sigue, se ha ganado (con qué medalla) o ha fallado (y por qué).
// Una restricción nueva es una entrada más en LIMITS.
import {
  eventLeaves,
  evaluate,
  leafKey,
  matchesEvent,
  type ConditionContext,
} from '../achievements/conditions';
import type { Laws } from '../rules/laws';
import { formatNumber } from '../render/format';
import { isAliveStar } from '../sim/bodies';
import type { SimEvent } from '../sim/events';
import type { World } from '../sim/state';
import type { Challenge, ChallengeLimits } from './scenario';

export type Medal = 'gold' | 'silver' | 'bronze';
export const MEDALS: readonly Medal[] = ['gold', 'silver', 'bronze'];
export const MEDAL_NAMES: Record<Medal, string> = {
  gold: 'oro',
  silver: 'plata',
  bronze: 'bronce',
};

/** Lo que miran las restricciones en cada comprobación. */
export interface LimitContext {
  /**
   * Estrellas que han brillado desde que empezó el reto: las del escenario y una por cada nube
   * encendida (si se parte en una pareja, cuenta como una).
   */
  starsLit: number;
  laws: Laws;
}

interface LimitRule<K extends keyof ChallengeLimits> {
  /** Cómo se lee en la pantalla de retos. */
  text(value: NonNullable<ChallengeLimits[K]>): string;
  /** Poderes que no se pueden usar (mandan sobre lo comprado). */
  locks?(value: NonNullable<ChallengeLimits[K]>): string[];
  /** Si se ha roto, el motivo; si no, null. */
  broken?(value: NonNullable<ChallengeLimits[K]>, ctx: LimitContext): string | null;
}

const stars = (n: number) => (n === 1 ? 'una estrella' : `${n} estrellas`);

export const LIMITS: { [K in keyof ChallengeLimits]-?: LimitRule<K> } = {
  maxStars: {
    text: (n) => (n === 1 ? 'Una sola estrella' : `Solo ${n} estrellas`),
    broken: (n, ctx) => (ctx.starsLit > n ? `Ya han brillado más de ${stars(n)}` : null),
  },
  noComets: {
    text: () => 'Sin cometas',
    locks: (on) => (on ? ['power:comet'] : []),
  },
  chaos: {
    text: () => 'Sin apagar el Modo caos',
    broken: (on, ctx) => (on && !ctx.laws.chaos ? 'Has apagado el Modo caos' : null),
  },
};

function limitEntries(limits: ChallengeLimits | undefined) {
  return Object.entries(limits ?? {}).filter(([k, v]) => k in LIMITS && v !== undefined) as Array<
    [keyof ChallengeLimits, never]
  >;
}

/** Las restricciones de un reto, en palabras. */
export function limitTexts(c: Challenge): string[] {
  return limitEntries(c.limits).map(([k, v]) => (LIMITS[k] as LimitRule<typeof k>).text(v));
}

/** Recompensas (poderes) que un reto no deja usar. */
export function challengeLocks(c: Challenge): string[] {
  return limitEntries(c.limits).flatMap(([k, v]) => LIMITS[k].locks?.(v) ?? []);
}

/** Primera restricción rota, o null. */
export function brokenLimit(c: Challenge, ctx: LimitContext): string | null {
  for (const [k, v] of limitEntries(c.limits)) {
    const why = LIMITS[k].broken?.(v, ctx) ?? null;
    if (why) return why;
  }
  return null;
}

/** La medalla que da cumplir el objetivo en `elapsedMy` millones de años (null: tarde). */
export function medalFor(elapsedMy: number, medalsMy: readonly number[]): Medal | null {
  const i = medalsMy.findIndex((limit) => elapsedMy <= limit);
  return i >= 0 ? MEDALS[i]! : null;
}

/** «Oro: 3.000 M años · plata: 5.000 · bronce: 8.000». */
export function medalTimesText(medalsMy: readonly number[]): string {
  const n = (v: number) => formatNumber(v);
  const [g, s, b] = medalsMy;
  return `Oro: ${n(g!)} M años · plata: ${n(s!)} · bronce: ${n(b!)}`;
}

/** ¿Es mejor la medalla `a` que la `b`? */
export function betterMedal(a: Medal, b: Medal | undefined): boolean {
  return b === undefined || MEDALS.indexOf(a) < MEDALS.indexOf(b);
}

/** Un reto en marcha (se guarda con la partida). */
export interface ChallengeRun {
  /** Id del reto incluido, o `code:<nombre>` si vino en un código. */
  id: string;
  name: string;
  challenge: Challenge;
  startYear: number;
  /** Leyes al empezar: cambiarlas anula el reto. */
  laws: Laws;
  starsLit: number;
  /** Dónde y cuándo nació la última (las de una nube que se parte cuentan como una). */
  lastBirth?: string;
  status: 'playing' | 'won' | 'failed';
  medal?: Medal;
  /** Por qué falló. */
  reason?: string;
  endYear?: number;
  /** Condiciones de evento del objetivo ya vistas (leafKey) y sus años. */
  seen: string[];
  years: Record<string, number[]>;
}

export function startRun(id: string, name: string, challenge: Challenge, world: World) {
  const run: ChallengeRun = {
    id,
    name,
    challenge,
    startYear: world.year,
    laws: { ...world.laws },
    starsLit: world.bodies.filter(isAliveStar).length,
    status: 'playing',
    seen: [],
    years: {},
  };
  return run;
}

/** Millones de años desde que empezó el reto (hasta que acabó, si ya acabó). */
export function elapsedMy(run: ChallengeRun, year: number): number {
  return ((run.endYear ?? year) - run.startYear) / 1e6;
}

/** Apunta un evento: estrellas encendidas y condiciones del objetivo. */
export function challengeEvent(run: ChallengeRun, e: SimEvent): void {
  if (run.status !== 'playing') return;
  if (e.type === 'star_born') {
    // Una nube que se parte da varias estrellas a la vez en el mismo sitio: cuentan como una,
    // así el azar del juego no hace fallar el reto.
    const birth = `${e.year}:${String(e.x)}:${String(e.y)}`;
    if (birth !== run.lastBirth) run.starsLit++;
    run.lastBirth = birth;
  }
  for (const leaf of eventLeaves(run.challenge.goal)) {
    if (!matchesEvent(leaf, e)) continue;
    const key = leafKey(leaf);
    if (!run.seen.includes(key)) run.seen.push(key);
    (run.years[key] ??= []).push(e.year);
  }
}

function lawsChanged(a: Laws, b: Laws): boolean {
  return Object.keys(a).some((k) => a[k as keyof Laws] !== b[k as keyof Laws]);
}

export type ChallengeOutcome =
  { kind: 'won'; medal: Medal } | { kind: 'failed'; reason: string } | null;

/**
 * Mira el reto: objetivo, restricciones, leyes y tiempo. Si acaba, lo apunta en `run` y devuelve
 * cómo; si sigue (o ya había acabado), null.
 */
export function checkRun(
  run: ChallengeRun,
  world: World,
  count: (name: string) => number,
  state: (name: string) => number,
): ChallengeOutcome {
  if (run.status !== 'playing') return null;
  const fail = (reason: string): ChallengeOutcome => {
    run.status = 'failed';
    run.reason = reason;
    run.endYear = world.year;
    return { kind: 'failed', reason };
  };
  const broken = brokenLimit(run.challenge, { starsLit: run.starsLit, laws: world.laws });
  if (broken) return fail(broken);
  if (lawsChanged(run.laws, world.laws)) return fail('Has cambiado las leyes del reto');
  const ctx: ConditionContext = {
    seen: (c) => run.seen.includes(leafKey(c)),
    years: (c) => run.years[leafKey(c)] ?? [],
    count,
    state,
  };
  const took = elapsedMy(run, world.year);
  const medal = medalFor(took, run.challenge.medalsMy);
  if (evaluate(run.challenge.goal, ctx) && medal) {
    run.status = 'won';
    run.medal = medal;
    run.endYear = world.year;
    return { kind: 'won', medal };
  }
  if (!medal) return fail('Se acabó el tiempo');
  return null;
}

/** La línea del reto en marcha: «Oro en 1.200 M años» o cómo acabó. */
export function runStatusText(run: ChallengeRun, year: number): string {
  if (run.status === 'won') return `¡Conseguido! Medalla de ${MEDAL_NAMES[run.medal!]}`;
  if (run.status === 'failed') return `Reto fallido: ${run.reason}`;
  const took = elapsedMy(run, year);
  const i = run.challenge.medalsMy.findIndex((limit) => took <= limit);
  const medal = MEDALS[Math.max(0, i)]!;
  const left = Math.max(0, Math.ceil(run.challenge.medalsMy[Math.max(0, i)]! - took));
  return `${MEDAL_NAMES[medal][0]!.toUpperCase()}${MEDAL_NAMES[medal].slice(1)} si lo logras en ${formatNumber(left)} M años`;
}

/** Medallas conseguidas (para siempre, en todos los universos) y el reto en marcha. */
export interface ChallengeState {
  best: Record<string, Medal>;
  run?: ChallengeRun;
}

/** Apunta una medalla si es mejor que la que había. Devuelve si lo era. */
export function recordMedal(state: ChallengeState, id: string, medal: Medal): boolean {
  if (!betterMedal(medal, state.best[id])) return false;
  state.best[id] = medal;
  return true;
}

/** Comprueba un reto leído de un código o de data/. Devuelve el motivo si está roto, o null. */
export function challengeProblem(raw: unknown): string | null {
  if (typeof raw !== 'object' || raw === null) return 'El reto está roto';
  const c = raw as Partial<Challenge>;
  if (typeof c.text !== 'string' || !c.text) return 'El reto no dice su objetivo';
  if (typeof c.goal !== 'object' || c.goal === null) return 'El reto no tiene objetivo';
  const m = c.medalsMy;
  if (
    !Array.isArray(m) ||
    m.length !== 3 ||
    !m.every((v) => typeof v === 'number' && v > 0) ||
    !(m[0]! <= m[1]! && m[1]! <= m[2]!)
  ) {
    return 'Los tiempos de las medallas están rotos';
  }
  if (c.limits !== undefined && (typeof c.limits !== 'object' || c.limits === null)) {
    return 'Las restricciones del reto están rotas';
  }
  for (const k of Object.keys(c.limits ?? {})) {
    if (!(k in LIMITS)) return `Restricción desconocida: ${k}`;
  }
  return null;
}
