// Linajes (fase 11, hito 8; anexo 2 §4): un notable muerto deja descendientes en su mismo sitio de
// la multitud (las generaciones siguientes y, si murió antes de tiempo, su heredera). Nada se
// guarda: el linaje sale de world.notables, del sitio y de la semilla. Cada rasgo pasa de una
// generación a la siguiente con `lineage.inheritChance` (una tirada propia por generación y rasgo:
// lo perdido no vuelve) y, pasadas `maxGenerations`, el linaje se acaba. Los rasgos de los notables
// vivos y de sus linajes empujan la personalidad de su civilización (traits.json `personality`),
// con `pushPerTrait` por rasgo y entre todas como mucho `maxPush`.
import type { PeopleRules, Rules } from '../../rules/config';
import { lifeAt } from '../../rules/lifespan';
import { hashSeed } from '../../rules/names';
import { TRAITS, withTrait, type TraitsData } from '../../rules/traits';
import type { Notable } from './notables';

export type LineageRules = PeopleRules['lineage'];

/** Un sitio de la multitud: planeta, pueblo y número. */
export interface SlotKey {
  planetId: number;
  tile: number;
  index: number;
}

/** El linaje de alguien: de quién desciende y qué le dejó. */
export interface Lineage {
  /** Quien empezó el linaje (el notable más antiguo de la cadena). */
  founder: string;
  /** El notable del que desciende directamente (el último de su sitio antes que ella). */
  parent: Notable;
  /** Generaciones desde quien lo empezó (1 = su hija). */
  generations: number;
  /** Los rasgos que le llegaron. */
  traits: string[];
}

function textHash(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = Math.imul(h, 31) + s.charCodeAt(i);
  return h >>> 0;
}

function slotHash(k: SlotKey): number {
  return hashSeed(k.planetId, k.tile, k.index, 0x11a9e);
}

/**
 * Los rasgos que quedan `depth` generaciones después de `fromGen` en el sitio: cada generación,
 * cada rasgo que aún queda pasa con `inheritChance`. Más allá de `maxGenerations`, ninguno.
 */
export function inheritedTraits(
  traits: readonly string[],
  slot: SlotKey,
  fromGen: number,
  depth: number,
  rules: LineageRules,
): string[] {
  if (depth < 1 || depth > rules.maxGenerations) return [];
  const seed = slotHash(slot);
  let left = [...traits];
  for (let k = 1; k <= depth && left.length > 0; k++) {
    left = left.filter(
      (t) => hashSeed(seed, fromGen + k, textHash(t)) / 0x100000000 < rules.inheritChance,
    );
  }
  return left;
}

function before(n: Notable, gen: number, heir: number): boolean {
  return n.gen < gen || (n.gen === gen && (n.heir ?? 0) < heir);
}

/** El último notable del sitio anterior a esa generación y heredera (de quien desciende). */
export function parentOf(
  list: readonly Notable[],
  slot: SlotKey,
  gen: number,
  heir = 0,
): Notable | undefined {
  let best: Notable | undefined;
  for (const n of list) {
    if (n.planetId !== slot.planetId || n.tile !== slot.tile || n.index !== slot.index) continue;
    if (!before(n, gen, heir)) continue;
    if (!best || before(best, n.gen, n.heir ?? 0)) best = n;
  }
  return best;
}

/**
 * El linaje de quien vive en el sitio en la generación `gen` (heredera `heir`): null si nadie de
 * antes en su sitio fue notable o si ya no le llegó ningún rasgo (el linaje se acabó).
 */
export function lineageOf(
  list: readonly Notable[],
  slot: SlotKey,
  gen: number,
  heir: number,
  rules: LineageRules,
): Lineage | null {
  const parent = parentOf(list, slot, gen, heir);
  if (!parent) return null;
  const depth = gen > parent.gen ? gen - parent.gen : heir - (parent.heir ?? 0);
  const traits = inheritedTraits(parent.traits, slot, parent.gen, depth, rules);
  if (traits.length === 0) return null;
  // Si quien la precede descendía a su vez de otro, el linaje viene de más atrás.
  const up = lineageOf(list, slot, parent.gen, parent.heir ?? 0, rules);
  return {
    founder: up ? up.founder : parent.name,
    parent,
    generations: depth + (up ? up.generations : 0),
    traits,
  };
}

/**
 * Los rasgos de una descendiente: los heredados y, detrás, los suyos que no choquen con ellos
 * (sin pasar del máximo de traits.json).
 */
export function mergeTraits(
  inherited: readonly string[],
  own: readonly string[],
  data: TraitsData = TRAITS,
): string[] {
  let out = [...inherited];
  for (const t of own) {
    if (out.length >= data.perPerson[1]) break;
    const next = withTrait(out, t, data);
    if (inherited.every((i) => next.includes(i))) out = next;
  }
  return out;
}

/** Un linaje (o un notable vivo) que empuja a su civilización en el año `year`. */
export interface LivingLine {
  civId: number;
  traits: string[];
}

/**
 * Lo que vive de cada sitio con notables en el año `year`: el último notable de cada sitio, si
 * vive, con sus rasgos; si murió, lo que heredó la generación de ahora. Sin el reloj de su sitio
 * (`life`) o sin civilización no se sabe y no cuenta.
 */
export function livingLines(list: readonly Notable[], year: number, rules: Rules): LivingLine[] {
  const lr = rules.surface.people.lineage;
  const adult = rules.surface.people.adultAge;
  const last = new Map<string, Notable>();
  for (const n of list) {
    const key = `${n.planetId}:${n.tile}:${n.index}`;
    const o = last.get(key);
    if (!o || before(o, n.gen, n.heir ?? 0)) last.set(key, n);
  }
  const out: LivingLine[] = [];
  for (const n of last.values()) {
    if (n.civId === undefined || !n.life) continue;
    const gen = lifeAt(n.life, year, adult).gen;
    if (gen === n.gen && n.died === undefined) {
      out.push({ civId: n.civId, traits: [...n.traits] });
      continue;
    }
    // Muerta: vive su descendiente (la heredera, si murió antes de tiempo en su generación).
    const heir = gen === n.gen ? (n.heir ?? 0) + 1 : 0;
    const line = lineageOf(list, n, gen, heir, lr);
    if (line) out.push({ civId: n.civId, traits: line.traits });
  }
  return out;
}

/**
 * Cuánto empuja cada personalidad a cada civilización: `pushPerTrait` × lo que suman sus rasgos
 * (traits.json `personality`, solo lo positivo); si entre todas pasan de `maxPush`, se reparten
 * `maxPush` en la misma proporción.
 */
export function civLeans(
  lines: readonly LivingLine[],
  rules: Rules,
  data: TraitsData = TRAITS,
): Map<number, Record<string, number>> {
  const { pushPerTrait, maxPush } = rules.surface.people.lineage;
  const out = new Map<number, Record<string, number>>();
  for (const l of lines) {
    const lean = out.get(l.civId) ?? {};
    for (const id of l.traits) {
      const def = data.traits.find((t) => t.id === id);
      for (const [k, w] of Object.entries(def?.personality ?? {})) {
        if (w > 0) lean[k] = (lean[k] ?? 0) + w * pushPerTrait;
      }
    }
    out.set(l.civId, lean);
  }
  for (const [id, lean] of out) {
    const total = Object.values(lean).reduce((a, v) => a + v, 0);
    if (total <= 0) {
      out.delete(id);
      continue;
    }
    if (total > maxPush) for (const k in lean) lean[k] = (lean[k]! * maxPush) / total;
  }
  return out;
}

/** La personalidad hacia la que más empujan (null si nada llega a `showFrom`). */
export function topLean(lean: Record<string, number> | undefined, rules: Rules): string | null {
  if (!lean) return null;
  let best: string | null = null;
  let most = rules.surface.people.lineage.showFrom;
  for (const [k, v] of Object.entries(lean)) {
    if (v >= most) {
      most = v;
      best = k;
    }
  }
  return best;
}
