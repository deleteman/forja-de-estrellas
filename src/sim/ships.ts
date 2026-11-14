// Naves interestelares (fase 8, docs/gdd/07-vida.md «Interestelares y galácticas»). La interestelar
// no tiene límite de alcance: cada vez que le toca expandirse (claimEveryMy, con su ritmo) elige el
// sistema con algo que reclamar más cercano a los suyos, esté donde esté, y lanza una nave
// (`ship_launched`) que tarda distancia / `life.expansion.shipCellsPerMy` millones de años. Al
// llegar pasa lo de siempre (colonia, vida propia, asentarse o guerra: `claimSystem` en
// expansion.ts). Si el destino ya no sirve, la nave sigue hacia el siguiente más cercano desde
// donde está (`ship_launched` con `retarget`). Una nave en camino por civilización; con la habilidad
// galáctica `fleet`, varias a la vez y mucho más rápidas (`expansion.fleet`). La nave va en línea
// recta desde donde salió hacia donde está ahora su estrella (las estrellas se mueven).
import type { Rules } from '../rules/config';
import { hasAbility } from '../rules/civs';
import { displayName, isAliveStar, type Body } from './bodies';
import type { Civ } from './civ';
import type { Planet } from './planets';
import { emit, findBody, type World } from './state';

export interface Ship {
  id: number;
  civId: number;
  /** Estrella destino. */
  toId: number;
  /** De dónde salió (celdas) y cuándo; cuándo llega. */
  fromX: number;
  fromY: number;
  departYear: number;
  arriveYear: number;
}

/** Lo que ofrece un sistema a una civilización (claimTarget de expansion.ts). */
export type ClaimTargetFn = (world: World, star: Body, rules: Rules, civ: Civ) => Planet | null;

/** Lo que la expansión hace al llegar (colonia, vida propia, asentarse o guerra). */
export type ClaimFn = (world: World, rules: Rules, civ: Civ, star: Body, planet: Planet) => void;

/** ¿Es de otra civilización este sistema? (la dueña, si la hay). */
function ownerOf(world: World, starId: number): Civ | undefined {
  return world.civs.find((c) => c.systems.includes(starId));
}

/** ¿Le sirve este sistema? No es suyo ni de una aliada, y tiene algo que reclamar. */
function claimable(world: World, rules: Rules, civ: Civ, star: Body, target: ClaimTargetFn) {
  if (!isAliveStar(star) || civ.systems.includes(star.id)) return null;
  const owner = ownerOf(world, star.id);
  if (owner && civ.allies.includes(owner.id)) return null;
  return target(world, star, rules, civ);
}

/** Cuántas naves puede tener en camino, a qué velocidad (celdas/M años) y cada cuánto lanza. */
export function fleetOf(civ: Civ, rules: Rules): {
  ships: number;
  shipCellsPerMy: number;
  claimEveryMy: number;
} {
  const e = rules.life.expansion;
  if (hasAbility(civ.stage, 'fleet', rules)) return e.fleet;
  return { ships: 1, shipCellsPerMy: e.shipCellsPerMy, claimEveryMy: e.claimEveryMy };
}

/**
 * El destino más cercano, sin límite de alcance. Distancia desde `from` (la nave en camino) o, si
 * no se da, desde el sistema más cercano de la civilización. null si no hay ninguno.
 */
export function nearestClaim(
  world: World,
  rules: Rules,
  civ: Civ,
  target: ClaimTargetFn,
  from?: { x: number; y: number },
): { star: Body; d: number; fromX: number; fromY: number } | null {
  const homes = from
    ? [from]
    : civ.systems.map((id) => findBody(world, id)).filter((s): s is Body => !!s);
  if (homes.length === 0) return null;
  // Lo que ya tiene una nave suya en camino no se elige otra vez.
  const sailing = new Set(shipsOf(world, civ).map((s) => s.toId));
  let best: { star: Body; d: number; fromX: number; fromY: number } | null = null;
  for (const star of world.bodies) {
    let d = Infinity;
    let o = homes[0]!;
    for (const h of homes) {
      const dh = Math.hypot(h.x - star.x, h.y - star.y);
      if (dh < d) {
        d = dh;
        o = h;
      }
    }
    if (best && d >= best.d) continue;
    if (sailing.has(star.id)) continue;
    if (!claimable(world, rules, civ, star, target)) continue;
    best = { star, d, fromX: o.x, fromY: o.y };
  }
  return best;
}

/** Años que tarda una nave en recorrer `cells` celdas (las de una galáctica, más deprisa). */
export function shipYears(cells: number, rules: Rules, civ?: Civ): number {
  const speed = civ ? fleetOf(civ, rules).shipCellsPerMy : rules.life.expansion.shipCellsPerMy;
  return (cells / speed) * 1e6;
}

/** La nave en camino de la civilización (la primera, si tiene varias). */
export function shipOf(world: World, civ: Civ): Ship | undefined {
  return world.ships.find((s) => s.civId === civ.id);
}

/** Todas sus naves en camino. */
export function shipsOf(world: World, civ: Civ): Ship[] {
  return world.ships.filter((s) => s.civId === civ.id);
}

/** Dónde está la nave ahora (en línea recta hacia donde está su estrella). */
export function shipPosition(world: World, ship: Ship): { x: number; y: number; t: number } {
  const to = findBody(world, ship.toId);
  const tx = to?.x ?? ship.fromX;
  const ty = to?.y ?? ship.fromY;
  const span = ship.arriveYear - ship.departYear;
  const t = span > 0 ? Math.min(1, Math.max(0, (world.year - ship.departYear) / span)) : 1;
  return { x: ship.fromX + (tx - ship.fromX) * t, y: ship.fromY + (ty - ship.fromY) * t, t };
}

function launch(
  world: World,
  rules: Rules,
  civ: Civ,
  dest: { star: Body; d: number; fromX: number; fromY: number },
  retarget: boolean,
): Ship {
  const ship: Ship = {
    id: world.nextShipId++,
    civId: civ.id,
    toId: dest.star.id,
    fromX: dest.fromX,
    fromY: dest.fromY,
    departYear: world.year,
    arriveYear: world.year + shipYears(dest.d, rules, civ),
  };
  world.ships.push(ship);
  emit(world, {
    type: 'ship_launched',
    civId: civ.id,
    name: civ.name,
    starId: dest.star.id,
    star: displayName(dest.star),
    arriveYear: ship.arriveYear,
    retarget,
    x: dest.fromX,
    y: dest.fromY,
  });
  return ship;
}

/**
 * Le toca expandirse: lanza una nave al destino más cercano. false si no hay ninguno o ya tiene
 * todas las que puede en camino (entonces espera).
 */
export function launchShip(world: World, rules: Rules, civ: Civ, target: ClaimTargetFn): boolean {
  if (shipsOf(world, civ).length >= fleetOf(civ, rules).ships) return false;
  const dest = nearestClaim(world, rules, civ, target);
  if (!dest) return false;
  launch(world, rules, civ, dest, false);
  return true;
}

/**
 * Las naves que han llegado: si el destino sigue sirviendo, `claim`; si no, siguen hacia el
 * siguiente más cercano desde donde están (o se pierden si no queda ninguno). Las de
 * civilizaciones que ya no existen desaparecen.
 */
export function updateShips(world: World, rules: Rules, target: ClaimTargetFn, claim: ClaimFn) {
  for (const ship of [...world.ships]) {
    const civ = world.civs.find((c) => c.id === ship.civId);
    if (!civ) {
      world.ships = world.ships.filter((s) => s !== ship);
      continue;
    }
    if (world.year < ship.arriveYear) continue;
    const at = shipPosition(world, ship);
    world.ships = world.ships.filter((s) => s !== ship);
    const star = findBody(world, ship.toId);
    const planet = star ? claimable(world, rules, civ, star, target) : null;
    if (star && planet) {
      claim(world, rules, civ, star, planet);
      continue;
    }
    const next = nearestClaim(world, rules, civ, target, at);
    if (next) launch(world, rules, civ, next, true);
  }
}
