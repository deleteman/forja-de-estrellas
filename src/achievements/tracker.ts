// Escucha el diario de eventos y el estado, y decide qué logros se consiguen.
import type { SimEvent } from '../sim/events';
import {
  evaluate,
  eventLeaves,
  leafKey,
  matchesEvent,
  type Condition,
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
}

/** Lo que hay que guardar para recuperar el progreso de logros. */
export interface TrackerState {
  unlocked: Array<{ id: string; year: number; altered: boolean }>;
  seen: string[];
  years: Record<string, number[]>;
}

/** Cuántos años se recuerdan por condición (para la forma within_my). */
const YEARS_KEPT = 50;

export class AchievementTracker {
  private seenKeys = new Set<string>();
  private yearsByKey = new Map<string, number[]>();
  private readonly leaves: EventCondition[];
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
  }

  /** Registra un evento y devuelve los logros que se acaban de conseguir. */
  onEvent(event: SimEvent): Unlock[] {
    this.lastYear = event.year;
    for (const leaf of this.leaves) {
      if (!matchesEvent(leaf, event)) continue;
      const key = leafKey(leaf);
      this.seenKeys.add(key);
      const list = this.yearsByKey.get(key) ?? [];
      list.push(event.year);
      if (list.length > YEARS_KEPT) list.shift();
      this.yearsByKey.set(key, list);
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
    };
    const fresh: Unlock[] = [];
    let altered: boolean | undefined;
    for (const def of this.defs) {
      if (this.unlocked.has(def.id)) continue;
      if (!evaluate(def.when, ctx)) continue;
      altered ??= this.provider.lawsAltered?.() ?? false;
      const unlock = { def, year, altered: altered && !HONEST_EXEMPT.includes(def.category) };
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

  /** ¿Se ha ganado esta recompensa ("power:push"...)? */
  hasReward(reward: string): boolean {
    return this.rewards.has(reward);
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

  get unlockedList(): Unlock[] {
    return [...this.unlocked.values()];
  }

  toState(): TrackerState {
    return {
      unlocked: this.unlockedList.map((u) => ({ id: u.def.id, year: u.year, altered: u.altered })),
      seen: [...this.seenKeys],
      years: Object.fromEntries(this.yearsByKey),
    };
  }

  /** Recupera el progreso guardado (los logros que ya no existan se ignoran). */
  restore(state: TrackerState): void {
    this.seenKeys = new Set(state.seen);
    this.yearsByKey = new Map(Object.entries(state.years ?? {}));
    for (const u of state.unlocked) {
      const def = this.defs.find((d) => d.id === u.id);
      if (!def) continue;
      this.unlocked.set(def.id, { def, year: u.year, altered: u.altered });
      for (const r of def.unlocks) this.rewards.add(r);
    }
  }
}
