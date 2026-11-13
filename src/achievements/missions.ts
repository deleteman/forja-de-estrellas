// Misiones (sección 11 del GDD): los tres logros sin conseguir más cercanos a lo que el jugador
// está haciendo. Primero los que miran el último evento relevante (si acaba de encender una
// gigante azul: Bum, Corazón de hierro...), luego los de la misma categoría que esos y después el
// resto; a igualdad, los que dan menos polvo (suelen ser más fáciles). Los ocultos nunca salen.
import { distinctLeaves, eventLeaves } from './conditions';
import type { AchievementDef } from './tracker';

export const MISSION_COUNT = 3;

const typesCache = new WeakMap<AchievementDef, string[]>();

/** Tipos de evento que mira un logro (se calculan una vez: las misiones se eligen cada fotograma). */
export function eventTypesOf(def: AchievementDef): string[] {
  let types = typesCache.get(def);
  if (!types) {
    types = [
      ...eventLeaves(def.when).map((c) => c.event),
      ...distinctLeaves(def.when).map((c) => c.distinct),
    ];
    typesCache.set(def, types);
  }
  return types;
}

/** Todos los tipos de evento que mira algún logro (los «relevantes» para las misiones). */
export function relevantEvents(defs: readonly AchievementDef[]): Set<string> {
  return new Set(defs.flatMap(eventTypesOf));
}

export function pickMissions(
  defs: readonly AchievementDef[],
  isUnlocked: (id: string) => boolean,
  lastEvent: string | null,
  count = MISSION_COUNT,
): AchievementDef[] {
  const related = lastEvent ? defs.filter((d) => eventTypesOf(d).includes(lastEvent)) : [];
  const categories = new Set(related.map((d) => d.category));
  const score = (d: AchievementDef) =>
    lastEvent && eventTypesOf(d).includes(lastEvent) ? 0 : categories.has(d.category) ? 1 : 2;
  return defs
    .map((d, i) => ({ d, i }))
    .filter(({ d }) => !d.hidden && !isUnlocked(d.id))
    .sort((a, b) => score(a.d) - score(b.d) || a.d.points - b.d.points || a.i - b.i)
    .slice(0, count)
    .map(({ d }) => d);
}
