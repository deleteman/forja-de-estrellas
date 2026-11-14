// Lo que la ficha dice de la nave interestelar de una civilización (sim/ships.ts):
// «hacia Kora: llega en 12 M años».
import { displayName } from '../../sim/bodies';
import type { Civ } from '../../sim/civ';
import { shipOf } from '../../sim/ships';
import { findBody, type World } from '../../sim/state';
import { formatAgeShort } from '../format';

/** «hacia X: llega en Y» de su nave en camino, o null si no tiene. */
export function shipText(world: World, civ: Civ): string | null {
  const ship = shipOf(world, civ);
  if (!ship) return null;
  const star = findBody(world, ship.toId);
  const left = Math.max(0, ship.arriveYear - world.year);
  const to = star ? displayName(star) : 'el vacío';
  return `hacia ${to}: llega en ${formatAgeShort(left)}`;
}
