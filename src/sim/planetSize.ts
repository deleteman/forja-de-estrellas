// Tamaño de un planeta en la simulación (fase 9): su masa (la guardada o, en partidas de antes,
// la que se deriva con su semilla) y su categoría. Reglas puras en rules/planetSizes.ts.
import type { Rules, SizeCategory } from '../rules/config';
import { legacyMass, loseVolatiles, sizeCategory, sizeRoll } from '../rules/planetSizes';
import { reclassify, type Planet } from './planets';
import { findBody, type World } from './state';

type Sized = Pick<Planet, 'id' | 'cls' | 'bornYear' | 'baseLuminosity' | 'mass'>;

/** Masa en Tierras: la que tiene o, si es de antes de tener masa, la derivada (no se guarda). */
export function massOf(p: Sized, rules: Rules): number {
  if (typeof p.mass === 'number') return p.mass;
  return legacyMass(p.cls, p.baseLuminosity, sizeRoll(p.id, p.bornYear, rules), rules);
}

export function categoryOf(p: Sized, rules: Rules): SizeCategory {
  return sizeCategory(p.cls, massOf(p, rules), rules);
}

/**
 * Cada comprobación de la vida: los planetas pequeños pierden agua y aire (`loseVolatilesPerMy`
 * de su categoría). Si con eso cambia su tipo (un océano que se seca), queda en su historia y en el
 * diario con la causa `volatiles`.
 */
export function updateSizes(world: World, rules: Rules, years: number): void {
  for (const p of world.planets) {
    const cat = categoryOf(p, rules);
    if (!cat.loseVolatilesPerMy) continue;
    p.bars = loseVolatiles(p.bars, cat, years);
    const host = findBody(world, p.hostId);
    if (host) reclassify(world, rules, p, host, 'volatiles');
  }
}
