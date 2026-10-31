// Nucleosíntesis (sección 4 del GDD): qué elementos descubre cada fábrica y cómo cambia la
// composición del gas que expulsa una estrella al morir. Funciones puras.
import type { Factory, Rules } from './config';
import type { ElementInfo } from './elements';
import {
  CARBON,
  CNO_GROUP,
  COMPOSITION_LENGTH,
  GROUPS,
  GROUP_COUNT,
  IRON,
  LINEAGE,
  NE_FE_GROUP,
} from './groups';

export function factory(rules: Rules, id: string): Factory {
  const f = rules.nucleosynthesis[id];
  if (!f) throw new Error(`Fábrica desconocida: ${id}`);
  return f;
}

/** Números atómicos que ilumina una fábrica: los de sus `sources` más sus `elements`. */
export function elementsForFactory(f: Factory, elements: readonly ElementInfo[]): number[] {
  const out = new Set<number>(f.elements);
  for (const e of elements) if (f.sources.includes(e.source)) out.add(e.z);
  return [...out].sort((a, b) => a - b);
}

/** Radio (celdas) del gas expulsado. */
export function ejectaRadius(f: Factory, massSolar: number): number {
  return Math.min(f.radius.max, f.radius.base + f.radius.perSolar * massSolar);
}

/** Qué parte de lo fabricado es carbono (del CNO) y qué parte es hierro (del neón–hierro). */
export interface Shares {
  carbon?: number;
  iron?: number;
}

/** Las proporciones de una fábrica de rules.json. */
export function factoryShares(f: Factory): Shares {
  return { carbon: f.carbonShare ?? 0, iron: f.ironShare ?? 0 };
}

/**
 * Composición del gas expulsado: la de la estrella, escalada a `amount`, con una parte del
 * hidrógeno (y si no llega, del helio) convertida en los grupos de `yields`. La suma se conserva.
 * Las marcas de carbono y hierro se heredan en proporción y crecen con lo fabricado según
 * `shares`. Si la estrella era de segunda generación o más, todo lo expulsado lleva la marca de
 * linaje.
 */
export function ejectaComposition(
  starComposition: number[],
  amount: number,
  yields: Record<string, number>,
  generation: number,
  shares: Shares = {},
): number[] {
  const out = new Array<number>(COMPOSITION_LENGTH).fill(0);
  let total = 0;
  for (let g = 0; g < GROUP_COUNT; g++) total += starComposition[g] ?? 0;
  if (amount <= 0) return out;
  if (total > 0) {
    const k = amount / total;
    for (let g = 0; g < GROUP_COUNT; g++) out[g] = (starComposition[g] ?? 0) * k;
    out[CARBON] = (starComposition[CARBON] ?? 0) * k;
    out[IRON] = (starComposition[IRON] ?? 0) * k;
  } else {
    out[0] = amount * 0.75;
    out[1] = amount * 0.25;
  }
  for (const [name, fraction] of Object.entries(yields)) {
    const g = GROUPS.indexOf(name as (typeof GROUPS)[number]);
    if (g < 0) throw new Error(`Grupo desconocido en yields: ${name}`);
    let want = amount * fraction;
    let made = 0;
    for (const from of [0, 1]) {
      const take = Math.min(want, out[from]!);
      out[from]! -= take;
      out[g]! += take;
      want -= take;
      made += take;
    }
    if (g === CNO_GROUP) out[CARBON]! += made * (shares.carbon ?? 0);
    if (g === NE_FE_GROUP) out[IRON]! += made * (shares.iron ?? 0);
  }
  if (generation >= 2) out[LINEAGE] = amount;
  return out;
}

/**
 * Generación de una estrella según el gas del que nace: 1 si es gas primordial, 2 si tiene
 * metales, 3 si además lleva restos de una estrella de segunda generación.
 */
export function generationFromComposition(comp: number[]): number {
  let total = 0;
  for (let g = 0; g < GROUP_COUNT; g++) total += comp[g] ?? 0;
  if (total <= 0) return 1;
  const metals = total - (comp[0] ?? 0) - (comp[1] ?? 0);
  if (metals / total < 1e-4) return 1;
  if ((comp[LINEAGE] ?? 0) / total < 1e-3) return 2;
  return 3;
}
