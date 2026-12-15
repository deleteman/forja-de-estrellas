// Rasgos de las personas (fase 11, hito 5; anexo 2 §4): tabla en data/traits.json. Puro: qué
// rasgos sale con cada persona (con su semilla), qué pasa al poner uno (quita su contrario y no
// pasa del máximo) y cuánto cambian sus necesidades y sus estados. Un rasgo nuevo es una entrada
// en la tabla; nada de esto sabe de ninguno en concreto.
import traitsJson from '../../data/traits.json';

export interface TraitDef {
  id: string;
  label: string;
  about: string;
  /** Lo que sale al azar (0: solo lo da algo del juego, como un fogonazo). */
  weight: number;
  /** El rasgo que no se puede tener a la vez. */
  opposite?: string;
  /** Multiplica lo que crece cada necesidad. */
  needs: Record<string, number>;
  /** Se suma a la puntuación de cada estado de people.json. */
  states: Record<string, number>;
  /** Multiplica las ganas de cada reacción (hito 6). */
  react: Record<string, number>;
  /** Empuje a cada personalidad de su civilización (hito 8). */
  personality: Record<string, number>;
  /** Amigos o rivales de más. */
  relations?: { friends?: number; rivals?: number };
}

export interface TraitsData {
  perPerson: [number, number];
  traits: TraitDef[];
}

export const TRAITS = traitsJson as unknown as TraitsData;

export function traitOf(id: string, data: TraitsData = TRAITS): TraitDef | undefined {
  return data.traits.find((t) => t.id === id);
}

/** ¿Choca `id` con alguno de `have` (es su contrario, o al revés)? */
function clashes(id: string, have: readonly string[], data: TraitsData): boolean {
  const def = traitOf(id, data);
  return have.some((h) => h === id || def?.opposite === h || traitOf(h, data)?.opposite === id);
}

/** Los rasgos con que nace alguien: entre perPerson[0] y [1], por pesos, sin contrarios. */
export function rollTraits(rnd: () => number, data: TraitsData = TRAITS): string[] {
  const [lo, hi] = data.perPerson;
  const n = lo + Math.floor(rnd() * (hi - lo + 1));
  const out: string[] = [];
  for (let k = 0; k < n; k++) {
    const pool = data.traits.filter((t) => t.weight > 0 && !clashes(t.id, out, data));
    const total = pool.reduce((a, t) => a + t.weight, 0);
    if (total <= 0) break;
    let left = rnd() * total;
    const pick = pool.find((t) => (left -= t.weight) < 0) ?? pool[pool.length - 1]!;
    out.push(pick.id);
  }
  return out;
}

/**
 * Los rasgos tras poner `id`: quita su contrario; si ya tiene el máximo (perPerson[1]), el nuevo
 * ocupa el sitio del más antiguo. Si ya lo tenía, nada cambia.
 */
export function withTrait(have: readonly string[], id: string, data: TraitsData = TRAITS): string[] {
  if (have.includes(id) || !traitOf(id, data)) return [...have];
  const def = traitOf(id, data)!;
  const kept = have.filter((h) => h !== def.opposite && traitOf(h, data)?.opposite !== id);
  while (kept.length >= data.perPerson[1]) kept.shift();
  return [...kept, id];
}

/** Lo que crece la necesidad `need` con estos rasgos (producto de sus multiplicadores). */
export function needRate(traits: readonly string[], need: string, data: TraitsData = TRAITS): number {
  let m = 1;
  for (const id of traits) m *= traitOf(id, data)?.needs[need] ?? 1;
  return m;
}

/** Lo que estos rasgos suman a la puntuación del estado `state`. */
export function stateBias(traits: readonly string[], state: string, data: TraitsData = TRAITS): number {
  let v = 0;
  for (const id of traits) v += traitOf(id, data)?.states[state] ?? 0;
  return v;
}

/** Las ganas de la reacción `reaction` (producto; 0 = nunca). */
export function reactWeight(
  traits: readonly string[],
  reaction: string,
  data: TraitsData = TRAITS,
): number {
  let m = 1;
  for (const id of traits) m *= traitOf(id, data)?.react[reaction] ?? 1;
  return m;
}

/** Amigos o rivales de más que dan estos rasgos. */
export function extraRelations(
  traits: readonly string[],
  kind: 'friends' | 'rivals',
  data: TraitsData = TRAITS,
): number {
  let n = 0;
  for (const id of traits) n += traitOf(id, data)?.relations?.[kind] ?? 0;
  return n;
}
