// Lo que pasa cuando una estrella echa gas al morir: el gas enriquecido se reparte alrededor y
// se descubren los elementos de esa fábrica.
import type { Rules } from '../rules/config';
import { ELEMENTS, elementByZ } from '../rules/elements';
import {
  ejectaComposition,
  ejectaRadius,
  elementsForFactory,
  factory,
  factoryShares,
} from '../rules/nucleosynthesis';
import { addComposition, forEachInCircle } from './gas';
import { mergeSeeds } from './seeds';
import { emit, type World } from './state';

export interface Ejection {
  factory: string;
  x: number;
  y: number;
  /** Masa expulsada en soles. */
  mass: number;
  /** Composición de la estrella que la expulsa (para escalarla). */
  composition: number[];
  generation: number;
  /** Estrellas responsables (para el registro de la tabla periódica). */
  names: string[];
  /** Si está, el gas cae solo a esta distancia (celdas) o más: sale disparado lejos (nova). */
  fromCells?: number;
  /** Elementos sembrados que llevaba la estrella: la nube nueva los recuerda. */
  seeded?: number[];
}

/** Reparte el gas expulsado en un círculo cuyo radio crece con la masa. */
export function depositEjecta(world: World, rules: Rules, e: Ejection): void {
  if (e.mass <= 0) return;
  const f = factory(rules, e.factory);
  const amount = e.mass / rules.gas.gasToSolar;
  const comp = ejectaComposition(e.composition, amount, f.yields, e.generation, factoryShares(f));
  const radius = ejectaRadius(f, e.mass);
  const cells: Array<[number, number]> = [];
  let total = 0;
  const inner = e.fromCells ?? 0;
  const cols = world.gas.cols;
  forEachInCircle(world.gas, e.x, e.y, radius, (i, w) => {
    if (inner > 0 && Math.hypot((i % cols) + 0.5 - e.x, Math.floor(i / cols) + 0.5 - e.y) < inner) {
      return;
    }
    cells.push([i, w]);
    total += w;
  });
  if (total <= 0) return;
  for (const [i, w] of cells) {
    if (e.seeded?.length) world.seeds[i] = mergeSeeds(world.seeds[i], e.seeded);
    addComposition(
      world.gas,
      i,
      comp.map((v) => (v * w) / total),
    );
  }
}

/** Descubre los elementos de una fábrica que aún no existían. Devuelve sus números atómicos. */
export function discoverFromFactory(
  world: World,
  rules: Rules,
  factoryId: string,
  names: string[],
  x?: number,
  y?: number,
): number[] {
  const fresh: number[] = [];
  for (const z of elementsForFactory(factory(rules, factoryId), ELEMENTS)) {
    if (world.discovered[z]) continue;
    world.discovered[z] = { year: world.year, factory: factoryId, names };
    const el = elementByZ(z);
    emit(world, {
      type: 'element_discovered',
      z,
      symbol: el?.symbol ?? '',
      name: el?.name ?? '',
      factory: factoryId,
      names,
      x,
      y,
    });
    fresh.push(z);
  }
  return fresh;
}

/**
 * Tras una supernova, los rayos cósmicos rompen átomos en sus restos: delayMy después llegan el
 * litio, el berilio y el boro. Solo se apunta uno a la vez y mientras falte alguno.
 */
export function scheduleCosmicRays(world: World, rules: Rules, e: Ejection): void {
  const c = rules.lateElements.cosmicRays;
  if (!c.after.includes(e.factory) || world.late.some((l) => l.kind === 'cosmic_rays')) return;
  const zs = elementsForFactory(factory(rules, 'cosmic_rays'), ELEMENTS);
  if (zs.every((z) => world.discovered[z])) return;
  world.late.push({
    kind: 'cosmic_rays',
    year: world.year + c.delayMy * 1e6,
    x: e.x,
    y: e.y,
    names: e.names,
  });
}

/** Expulsa el gas y descubre los elementos de su fábrica. */
export function eject(world: World, rules: Rules, e: Ejection): void {
  depositEjecta(world, rules, e);
  discoverFromFactory(world, rules, e.factory, e.names, e.x, e.y);
  scheduleCosmicRays(world, rules, e);
}
