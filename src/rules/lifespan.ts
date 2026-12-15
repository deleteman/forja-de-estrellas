// Vida y muerte de la gente de la superficie (fase 11, hito 5; decisión del diseñador del 15 dic:
// generaciones derivadas). Cada sitio de la multitud de un pueblo (su número) es una casa por la
// que pasan generaciones: a cada una le toca vivir de `adultAge` hasta su esperanza de vida, que
// sale de la etapa (rules.surface.people.lifespan) × la raza (races.json `lifespan`) ± `lifeSpread`.
// Con el año del mundo se sabe qué generación vive ahora en ese sitio y qué edad tiene: nada se
// guarda y, al pasar tiempo cósmico, la gente muere y la sustituye la siguiente.
import type { PeopleRules } from './config';
import { hashSeed, seededRandom } from './names';

/** Lo que dura la vida adulta en un sitio (años) y dónde empieza su reloj. */
export interface LifeSlot {
  /** Años de vida adulta de cada generación (esperanza de vida − adultAge). */
  span: number;
  /** Desfase del sitio, para que no mueran todos a la vez. */
  offset: number;
}

/** La esperanza de vida de una etapa y una raza (años). */
export function lifeExpectancy(people: PeopleRules, stage: string, raceFactor = 1): number {
  const table = people.lifespan;
  const base = table[stage] ?? Math.max(...Object.values(table));
  return base * raceFactor;
}

/** El reloj de la vida de un sitio, con su semilla. */
export function lifeSlot(people: PeopleRules, stage: string, raceFactor: number, seed: number): LifeSlot {
  const rnd = seededRandom(hashSeed(seed, 0x11fe));
  const life = lifeExpectancy(people, stage, raceFactor) * (1 + people.lifeSpread * (2 * rnd() - 1));
  const span = Math.max(1, life - people.adultAge);
  return { span, offset: rnd() * span };
}

/** Qué generación vive en el sitio en el año `year` y cuántos años tiene. */
export function lifeAt(slot: LifeSlot, year: number, adultAge: number): { gen: number; age: number } {
  const t = Math.max(0, year) + slot.offset;
  const gen = Math.floor(t / slot.span);
  return { gen, age: adultAge + (t - gen * slot.span) };
}

/** El año en que muere la generación `gen` del sitio. */
export function deathYear(slot: LifeSlot, gen: number): number {
  return (gen + 1) * slot.span - slot.offset;
}
