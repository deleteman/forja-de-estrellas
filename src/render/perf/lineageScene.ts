// Escena para probar los linajes (fase 11, hito 8): ?bench=lineage. Es la de ?bench=towns (un
// planeta con civilización por etapa; abre Metales o el de &stage=) y, en cuanto se ve gente en la
// capital, `seedLineages` convierte a varias personas en notables con dos rasgos que empujan a su
// civilización hacia otra personalidad (la ficha del planeta dice «tira a …» y el diario lo
// cuenta). Solo elige a quien pasará algún rasgo a su hija, y adelanta el reloj hasta `lead` años
// antes de que muera la primera: al darle a ▶ (velocidad Año) muere, sale en el diario y en su
// sitio aparece su descendiente con la marca de linaje. No sustituye a la partida guardada.
import type { Rules } from '../../rules/config';
import { deathYear } from '../../rules/lifespan';
import { TRAITS, withTrait, type TraitsData } from '../../rules/traits';
import { keepNotable } from '../../sim/people/actions';
import type { Crowd } from '../../sim/people/crowd';
import { inheritedTraits } from '../../sim/people/lineage';
import { addHistory } from '../../sim/people/notables';
import type { World } from '../../sim/state';

/** Cuántas personas de la capital pasan a ser notables. */
export const LINEAGE_FOUNDERS = 4;
/** Años antes de la primera muerte en los que arranca (a velocidad Año, unos segundos). */
export const LINEAGE_LEAD_YEARS = 3;

/** La personalidad hacia la que empujan: expansiva, salvo que ya lo sea (entonces científica). */
export function leanTarget(personality: string): string {
  return personality === 'expansive' ? 'scientific' : 'expansive';
}

/** Dos rasgos que se pueden tener a la vez y empujan más hacia `target`. */
export function pushingTraits(target: string, data: TraitsData = TRAITS): string[] {
  const best = data.traits
    .filter((t) => t.weight > 0 && (t.personality?.[target] ?? 0) > 0)
    .sort((a, b) => (b.personality?.[target] ?? 0) - (a.personality?.[target] ?? 0));
  let out: string[] = [];
  for (const t of best) {
    if (out.length >= 2) break;
    out = withTrait(out, t.id, data);
  }
  return out;
}

export interface SeededLineages {
  /** El año del mundo desde el que arrancar (lead años antes de la primera muerte). */
  year: number;
  /** A quién se hizo notable (su número en la multitud). */
  founders: number[];
  target: string;
}

/**
 * Hace notables a hasta LINEAGE_FOUNDERS personas de la multitud (las que dejarán algún rasgo a su
 * hija) con los rasgos que empujan; devuelve el año del que arrancar, o null si nadie sirve.
 */
export function seedLineages(
  world: World,
  crowd: Crowd,
  rules: Rules,
  lead = LINEAGE_LEAD_YEARS,
): SeededLineages | null {
  const civ = world.civs.find((c) => c.id === crowd.civId);
  if (!civ) return null;
  const target = leanTarget(civ.personality);
  const traits = pushingTraits(target);
  const lr = rules.surface.people.lineage;
  const founders: number[] = [];
  let firstDeath = Infinity;
  for (let i = 0; i < crowd.active && founders.length < LINEAGE_FOUNDERS; i++) {
    const p = crowd.people[i]!;
    if (p.notable || p.leader) continue;
    const slot = { planetId: crowd.planetId, tile: crowd.tile, index: i };
    if (inheritedTraits(traits, slot, p.gen, 1, lr).length === 0) continue;
    p.traits = [...traits];
    addHistory(
      p.history,
      { year: crowd.year, text: 'Empezó una familia que dará que hablar' },
      crowd.rules.historyMax,
    );
    keepNotable(world, crowd, p);
    founders.push(i);
    firstDeath = Math.min(firstDeath, deathYear(crowd.slot(i), p.gen));
  }
  if (founders.length === 0) return null;
  return { year: Math.max(world.year, Math.floor(firstDeath - lead)), founders, target };
}
