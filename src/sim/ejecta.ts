// Lo que pasa cuando una estrella echa gas al morir: el gas enriquecido se reparte alrededor y
// se descubren los elementos de esa fábrica.
import type { Rules } from '../rules/config';
import { ELEMENTS, elementByZ } from '../rules/elements';
import {
  ejectaComposition,
  ejectaRadius,
  elementsForFactory,
  factory,
} from '../rules/nucleosynthesis';
import { addComposition, forEachInCircle } from './gas';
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
}

/** Reparte el gas expulsado en un círculo cuyo radio crece con la masa. */
export function depositEjecta(world: World, rules: Rules, e: Ejection): void {
  if (e.mass <= 0) return;
  const f = factory(rules, e.factory);
  const amount = e.mass / rules.gas.gasToSolar;
  const comp = ejectaComposition(e.composition, amount, f.yields, e.generation);
  const radius = ejectaRadius(f, e.mass);
  const cells: Array<[number, number]> = [];
  let total = 0;
  forEachInCircle(world.gas, e.x, e.y, radius, (i, w) => {
    cells.push([i, w]);
    total += w;
  });
  if (total <= 0) return;
  for (const [i, w] of cells) {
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

/** Expulsa el gas y descubre los elementos de su fábrica. */
export function eject(world: World, rules: Rules, e: Ejection): void {
  depositEjecta(world, rules, e);
  discoverFromFactory(world, rules, e.factory, e.names, e.x, e.y);
}
