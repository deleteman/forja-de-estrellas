// Escucha el diario de eventos y el estado, y decide qué logros se consiguen.
import { dustFor } from '../rules/stardust';
import type { SimEvent } from '../sim/events';
import {
  distinctKey,
  distinctLeaves,
  evaluate,
  eventLeaves,
  leafKey,
  matchesEvent,
  type Condition,
  type DistinctCondition,
  type EventCondition,
} from './conditions';

export interface AchievementDef {
  id: string;
  category: string;
  name: string;
  /** Cómo se consigue, explicado (se ve al tocar el logro). */
  how?: string;
  hint: string;
  lesson: string;
  points: number;
  hidden: boolean;
  /** Recompensas: "power:push", "scenario:cementerio"... */
  unlocks: string[];
  when: Condition;
}

export interface StateProvider {
  count(name: string): number;
  state(name: string): number;
  /** ¿Hay alguna ley del universo fuera de su valor normal? (sin esto, nunca). */
  lawsAltered?(): boolean;
  /** Parte del polvo que dan los logros con las leyes de ahora (sin esto, todo: 1). */
  dustFactor?(): number;
}

/**
 * Regla de honestidad (sección 9 del GDD): un logro conseguido con leyes alteradas lleva
 * asterisco, salvo los de estas categorías, que precisamente piden alterarlas (Científico loco).
 */
export const HONEST_EXEMPT: readonly string[] = ['G'];

export interface Unlock {
  def: AchievementDef;
  year: number;
  /** Conseguido con alguna ley del universo alterada (lleva asterisco en la lista). */
  altered: boolean;
  /** Polvo de estrellas que dio (sus puntos, menos si las leyes lo ponían fácil). */
  dust: number;
}

/** Lo que hay que guardar para recuperar el progreso de logros. */
export interface TrackerState {
  /** `dust` falta en las partidas de antes del polvo: entonces dan sus puntos enteros. */
  unlocked: Array<{ id: string; year: number; altered: boolean; dust?: number }>;
  seen: string[];
  years: Record<string, number[]>;
  /** Mejor título alcanzado (achievements/titles.ts); falta en partidas de antes de los títulos. */
  title?: string;
  /** Valores distintos vistos por condición `distinct` (fichas leídas...). */
  distinct?: Record<string, string[]>;
}

/** Cuántos años se recuerdan por condición (para la forma within_my). */
const YEARS_KEPT = 50;

export class AchievementTracker {
  private seenKeys = new Set<string>();
  /** Mejor título alcanzado (lo sube titles.ts `climbTitle`; se guarda para que no baje). */
  title: string | null = null;
  private yearsByKey = new Map<string, number[]>();
  private distinctByKey = new Map<string, Set<string>>();
  private readonly leaves: EventCondition[];
  private readonly distincts: DistinctCondition[];
  private readonly unlocked = new Map<string, Unlock>();
  private readonly rewards = new Set<string>();
  private lastYear = 0;

  constructor(
    readonly defs: AchievementDef[],
    private readonly provider: StateProvider,
  ) {
    const unique = new Map<string, EventCondition>();
    for (const d of defs) for (const leaf of eventLeaves(d.when)) unique.set(leafKey(leaf), leaf);
    this.leaves = [...unique.values()];
    const distinct = new Map<string, DistinctCondition>();
    for (const d of defs) for (const c of distinctLeaves(d.when)) distinct.set(distinctKey(c), c);
    this.distincts = [...distinct.values()];
  }

  /** Registra un evento y devuelve los logros que se acaban de conseguir. */
  onEvent(event: SimEvent): Unlock[] {
    this.lastYear = event.year;
    for (const leaf of this.leaves) {
      if (!matchesEvent(leaf, event, (n) => this.provider.state(n))) continue;
      const key = leafKey(leaf);
      this.seenKeys.add(key);
      const list = this.yearsByKey.get(key) ?? [];
      list.push(event.year);
      if (list.length > YEARS_KEPT) list.shift();
      this.yearsByKey.set(key, list);
    }
    for (const c of this.distincts) {
      if (event.type !== c.distinct || event[c.by] === undefined) continue;
      const key = distinctKey(c);
      const set = this.distinctByKey.get(key) ?? new Set<string>();
      set.add(String(event[c.by]));
      this.distinctByKey.set(key, set);
    }
    return this.check(event.year);
  }

  /** Revisa todos los logros pendientes (para las condiciones de recuento y estado). */
  check(year = this.lastYear): Unlock[] {
    this.lastYear = year;
    const ctx = {
      seen: (c: EventCondition) => this.seenKeys.has(leafKey(c)),
      years: (c: EventCondition) => this.yearsByKey.get(leafKey(c)) ?? [],
      count: (n: string) => this.provider.count(n),
      state: (n: string) => this.provider.state(n),
      distinct: (c: DistinctCondition) => this.distinctByKey.get(distinctKey(c))?.size ?? 0,
    };
    const fresh: Unlock[] = [];
    let altered: boolean | undefined;
    let factor: number | undefined;
    for (const def of this.defs) {
      if (this.unlocked.has(def.id)) continue;
      if (!evaluate(def.when, ctx)) continue;
      altered ??= this.provider.lawsAltered?.() ?? false;
      factor ??= this.provider.dustFactor?.() ?? 1;
      const unlock = {
        def,
        year,
        altered: altered && !HONEST_EXEMPT.includes(def.category),
        dust: dustFor(def.points, factor, def.category),
      };
      this.unlocked.set(def.id, unlock);
      for (const r of def.unlocks) this.rewards.add(r);
      fresh.push(unlock);
    }
    return fresh;
  }

  isUnlocked(id: string): boolean {
    return this.unlocked.has(id);
  }

  unlockOf(id: string): Unlock | undefined {
    return this.unlocked.get(id);
  }

  /** Lo que regalan los títulos alcanzados (lo pone gameTitles.ts al mirar el título). */
  titleRewards: ReadonlySet<string> = new Set();

  /** ¿Se ha ganado esta recompensa ("power:push"...), con un logro o un título? */
  hasReward(reward: string): boolean {
    return this.rewards.has(reward) || this.titleRewards.has(reward);
  }

  /** Quién da una recompensa (para la pista de un poder bloqueado). */
  sourceOf(reward: string): AchievementDef | undefined {
    return this.defs.find((d) => d.unlocks.includes(reward));
  }

  get points(): number {
    let p = 0;
    for (const u of this.unlocked.values()) p += u.def.points;
    return p;
  }

  /** Polvo de estrellas ganado en total (lo gastado no se resta: de esto salen los títulos). */
  get dustEarned(): number {
    let d = 0;
    for (const u of this.unlocked.values()) d += u.dust;
    return d;
  }

  get unlockedList(): Unlock[] {
    return [...this.unlocked.values()];
  }

  toState(): TrackerState {
    return {
      unlocked: this.unlockedList.map((u) => ({
        id: u.def.id,
        year: u.year,
        altered: u.altered,
        dust: u.dust,
      })),
      seen: [...this.seenKeys],
      years: Object.fromEntries(this.yearsByKey),
      ...(this.title ? { title: this.title } : {}),
      ...(this.distinctByKey.size
        ? {
            distinct: Object.fromEntries([...this.distinctByKey].map(([k, set]) => [k, [...set]])),
          }
        : {}),
    };
  }

  /** Recupera el progreso guardado (los logros que ya no existan se ignoran). */
  restore(state: TrackerState): void {
    this.seenKeys = new Set(state.seen);
    this.yearsByKey = new Map(Object.entries(state.years ?? {}));
    this.title = typeof state.title === 'string' ? state.title : null;
    this.distinctByKey = new Map(
      Object.entries(state.distinct ?? {}).map(([k, v]) => [k, new Set(v)]),
    );
    for (const u of state.unlocked) {
      const def = this.defs.find((d) => d.id === u.id);
      if (!def) continue;
      const dust = typeof u.dust === 'number' && u.dust >= 0 ? u.dust : def.points;
      this.unlocked.set(def.id, { def, year: u.year, altered: u.altered, dust });
      for (const r of def.unlocks) this.rewards.add(r);
    }
  }
}
