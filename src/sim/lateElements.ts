// Elementos que llegan tarde (sección 4 del GDD): litio, berilio y boro por rayos cósmicos un
// tiempo después de una supernova, y el tecnecio y el prometio, que parpadean un instante en una
// gigante roja y solo cuentan si el jugador la toca entonces. La desintegración radiactiva está
// en planets.ts, porque ocurre dentro de los planetas.
import type { Rules } from '../rules/config';
import { elementByZ } from '../rules/elements';
import { displayName, type Body } from './bodies';
import { discoverFromFactory } from './ejecta';
import { emit, type World } from './state';

/** Llegan los rayos cósmicos que tocaba (evento `cosmic_rays` y litio, berilio y boro). */
export function updateLate(world: World, rules: Rules): void {
  if (world.late.length === 0) return;
  const due = world.late.filter((l) => l.year <= world.year);
  if (due.length === 0) return;
  world.late = world.late.filter((l) => l.year > world.year);
  for (const l of due) {
    emit(world, { type: 'cosmic_rays', x: l.x, y: l.y, names: l.names });
    discoverFromFactory(world, rules, 'cosmic_rays', l.names, l.x, l.y);
  }
}

/** ¿Está parpadeando ahora un elemento efímero en esta gigante roja? */
export function ephemeralActive(star: Body, rules: Rules): boolean {
  const e = rules.lateElements.ephemeral;
  return (
    star.phase === 'red_giant' &&
    !star.ephemeralSeen &&
    star.phaseSeconds >= e.delaySeconds &&
    star.phaseSeconds < e.delaySeconds + e.seconds
  );
}

/** Qué elemento efímero parpadea: el primero que falte; si están todos, uno según la estrella. */
export function ephemeralElement(world: World, star: Body, rules: Rules): number {
  const list = rules.lateElements.ephemeral.elements;
  return list.find((z) => !world.discovered[z]) ?? list[star.id % list.length] ?? 0;
}

/**
 * Tocar la gigante roja mientras parpadea: `ephemeral_seen` y el elemento queda descubierto.
 * Solo una vez por gigante roja. Devuelve el número atómico visto (o null).
 */
export function touchEphemeral(world: World, rules: Rules, star: Body): number | null {
  if (!ephemeralActive(star, rules)) return null;
  const z = ephemeralElement(world, star, rules);
  star.ephemeralSeen = true;
  const el = elementByZ(z);
  const names = [displayName(star)];
  emit(world, {
    type: 'ephemeral_seen',
    id: star.id,
    z,
    symbol: el?.symbol ?? '',
    x: star.x,
    y: star.y,
  });
  if (!world.discovered[z]) {
    world.discovered[z] = { year: world.year, factory: 'ephemeral', names };
    emit(world, {
      type: 'element_discovered',
      z,
      symbol: el?.symbol ?? '',
      name: el?.name ?? '',
      factory: 'ephemeral',
      names,
      x: star.x,
      y: star.y,
    });
  }
  return z;
}
