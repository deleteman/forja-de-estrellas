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
}

export interface Unlock {
  def: AchievementDef;
  year: number;
}

export class AchievementTracker {
  private readonly seenKeys = new Set<string>();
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
      if (matchesEvent(leaf, event)) this.seenKeys.add(leafKey(leaf));
    }
    return this.check(event.year);
  }

  /** Revisa todos los logros pendientes (para las condiciones de recuento y estado). */
  check(year = this.lastYear): Unlock[] {
    this.lastYear = year;
    const ctx = {
      seen: (c: EventCondition) => this.seenKeys.has(leafKey(c)),
      count: (n: string) => this.provider.count(n),
      state: (n: string) => this.provider.state(n),
    };
    const fresh: Unlock[] = [];
    for (const def of this.defs) {
      if (this.unlocked.has(def.id)) continue;
      if (!evaluate(def.when, ctx)) continue;
      const unlock = { def, year };
      this.unlocked.set(def.id, unlock);
      for (const r of def.unlocks) this.rewards.add(r);
      fresh.push(unlock);
    }
    return fresh;
  }

  isUnlocked(id: string): boolean {
    return this.unlocked.has(id);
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
}
