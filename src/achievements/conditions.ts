// Condiciones declarativas de los logros (forma `when` de data/achievements.json).
// Nunca hay código especial por logro: todo se expresa con estas formas.
import type { SimEvent } from '../sim/events';

export interface Comparison {
  eq?: unknown;
  ne?: unknown;
  gt?: number;
  gte?: number;
  lt?: number;
  lte?: number;
}

/**
 * Ha ocurrido un evento de ese tipo, con filtros opcionales sobre sus datos (`where`) y sobre el
 * estado del mundo en ese momento (`state`: { "law:gravity": { "lte": 0.5 } }).
 */
export interface EventCondition {
  event: string;
  where?: Record<string, unknown>;
  state?: Record<string, unknown>;
}

/** Cuántos valores distintos de `by` han traído los eventos `distinct` (30 fichas leídas...). */
export interface DistinctCondition extends Comparison {
  distinct: string;
  by: string;
}

/** Recuento sobre el estado: `elements`, `stars_alive`, `planets`... */
export interface CountCondition extends Comparison {
  count: string;
}

/** Valor del estado: `year`... */
export interface StateCondition extends Comparison {
  state: string;
}

export interface AllCondition {
  all: Condition[];
}

export interface AnyCondition {
  any: Condition[];
}

/** Varios eventos en poco tiempo: `times` eventos dentro de `within_my` millones de años. */
export interface WithinCondition extends EventCondition {
  within_my: number;
  times: number;
}

export type Condition =
  | EventCondition
  | WithinCondition
  | CountCondition
  | StateCondition
  | DistinctCondition
  | AllCondition
  | AnyCondition;

export interface ConditionContext {
  /** ¿Se ha visto ya algún evento que cumpla esta condición? */
  seen(cond: EventCondition): boolean;
  /** Años en que ocurrieron los eventos que cumplen la condición (de más antiguo a más nuevo). */
  years(cond: EventCondition): readonly number[];
  count(name: string): number;
  state(name: string): number;
  /** Valores distintos vistos para una condición `distinct` (0 si no se lleva la cuenta). */
  distinct?(cond: DistinctCondition): number;
}

const COMPARISON_KEYS = ['eq', 'ne', 'gt', 'gte', 'lt', 'lte'] as const;

function isComparison(v: unknown): v is Comparison {
  return (
    typeof v === 'object' &&
    v !== null &&
    !Array.isArray(v) &&
    Object.keys(v).some((k) => (COMPARISON_KEYS as readonly string[]).includes(k))
  );
}

/** Compara un valor con una comparación ({ gte: 8 }, { eq: 'red_dwarf' }...). */
export function compare(value: unknown, cmp: Comparison): boolean {
  if ('eq' in cmp && value !== cmp.eq) return false;
  if ('ne' in cmp && value === cmp.ne) return false;
  const numeric = typeof value === 'number' ? value : NaN;
  if (cmp.gt !== undefined && !(numeric > cmp.gt)) return false;
  if (cmp.gte !== undefined && !(numeric >= cmp.gte)) return false;
  if (cmp.lt !== undefined && !(numeric < cmp.lt)) return false;
  if (cmp.lte !== undefined && !(numeric <= cmp.lte)) return false;
  return true;
}

function fits(value: unknown, expected: unknown): boolean {
  return isComparison(expected) ? compare(value, expected) : value === expected;
}

/**
 * ¿Cumple el evento la condición? Un valor suelto en `where` o `state` significa igualdad.
 * `state` mira el estado en ese momento: sin `state()` no se cumple nunca.
 */
export function matchesEvent(
  cond: EventCondition,
  event: SimEvent,
  state?: (name: string) => number,
): boolean {
  if (event.type !== cond.event) return false;
  for (const [key, expected] of Object.entries(cond.where ?? {})) {
    if (!fits(event[key], expected)) return false;
  }
  for (const [name, expected] of Object.entries(cond.state ?? {})) {
    if (!state || !fits(state(name), expected)) return false;
  }
  return true;
}

export function evaluate(cond: Condition, ctx: ConditionContext): boolean {
  if ('all' in cond) return cond.all.every((c) => evaluate(c, ctx));
  if ('any' in cond) return cond.any.some((c) => evaluate(c, ctx));
  if ('within_my' in cond) return happenedWithin(ctx.years(cond), cond.times, cond.within_my);
  if ('event' in cond) return ctx.seen(cond);
  if ('distinct' in cond) return compare(ctx.distinct?.(cond) ?? 0, cond);
  if ('count' in cond) return compare(ctx.count(cond.count), cond);
  if ('state' in cond) return compare(ctx.state(cond.state), cond);
  return false;
}

/** ¿Hay `times` años de la lista que quepan en una ventana de `withinMy` millones de años? */
export function happenedWithin(years: readonly number[], times: number, withinMy: number): boolean {
  if (times <= 0) return true;
  for (let i = times - 1; i < years.length; i++) {
    if (years[i]! - years[i - times + 1]! <= withinMy * 1e6) return true;
  }
  return false;
}

/** Todas las condiciones de evento que aparecen dentro de una condición. */
export function eventLeaves(cond: Condition): EventCondition[] {
  if ('all' in cond) return cond.all.flatMap(eventLeaves);
  if ('any' in cond) return cond.any.flatMap(eventLeaves);
  if ('event' in cond) return [cond];
  return [];
}

/** Todas las condiciones `distinct` que aparecen dentro de una condición. */
export function distinctLeaves(cond: Condition): DistinctCondition[] {
  if ('all' in cond) return cond.all.flatMap(distinctLeaves);
  if ('any' in cond) return cond.any.flatMap(distinctLeaves);
  if ('distinct' in cond) return [cond];
  return [];
}

/** Clave estable de una condición de evento (para recordar que ya se cumplió). */
export function leafKey(cond: EventCondition): string {
  const base: unknown[] = [cond.event, cond.where ?? {}];
  // Las de antes no tienen `state`: su clave no cambia (las partidas guardadas la reconocen).
  if (cond.state) base.push(cond.state);
  return JSON.stringify(base);
}

/** Clave de una condición `distinct`. */
export function distinctKey(cond: DistinctCondition): string {
  return JSON.stringify([cond.distinct, cond.by]);
}
