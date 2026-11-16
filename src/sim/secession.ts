// Secesión (fase 8, balance de la Galáctica): un imperio muy grande no lo cubre todo. Desde
// `life.expansion.secession.minSystems`, en cada comprobación de la vida hay `chancePerMy` (por
// millón de años, azar propio con hashSeed: no mueve el del mundo) de que su sistema más lejano a
// la capital se independice. La nueva civilización (newCiv, misma raza) se lleva ese sistema y los
// suyos más cercanos a él (`share`), con sus pueblos y ciudades (leavePlanet con heredera), y
// empieza `stageDrop` etapas por debajo. No son aliadas: si sus naves se cruzan, hay guerra.
// Evento `civ_seceded`. Nada aquí dibuja.
import { secessionChance, secessionSize } from '../rules/civs';
import type { Rules } from '../rules/config';
import { stageIndex } from '../rules/life';
import { hashSeed, seededRandom } from '../rules/names';
import { displayName, isAliveStar, type Body } from './bodies';
import { civPlanets, leavePlanet, newCiv, type Civ } from './civ';
import { findPlanet, planetName, type Planet } from './planets';
import { emit, findBody, type World } from './state';

/** Marca del azar de la secesión (para que no coincida con otras tiradas de la misma civilización). */
const SECESSION_SALT = 0x5ece;

/** La estrella de la capital: la de su planeta natal o, si ya no existe, su primer sistema. */
function capitalStar(world: World, civ: Civ): Body | undefined {
  return findBody(world, findPlanet(world, civ.homeId)?.hostId ?? civ.systems[0] ?? -1);
}

/**
 * El sistema que se escindiría: el más lejano a la capital donde manda en algún planeta (no la
 * capital). null si no hay ninguno.
 */
export function rebelSystem(world: World, civ: Civ): { star: Body; planet: Planet } | null {
  const capital = capitalStar(world, civ);
  if (!capital) return null;
  const ruled = civPlanets(world, civ).filter((p) => p.life?.civId === civ.id);
  let best: { star: Body; planet: Planet; d: number } | null = null;
  for (const id of civ.systems) {
    if (id === capital.id) continue;
    const star = findBody(world, id);
    const planet = ruled.find((p) => p.hostId === id);
    if (!star || !planet || !isAliveStar(star)) continue;
    const d = Math.hypot(star.x - capital.x, star.y - capital.y);
    if (!best || d > best.d) best = { star, planet, d };
  }
  return best && { star: best.star, planet: best.planet };
}

/**
 * Se independiza su sistema más lejano con los más cercanos a él. Devuelve la nueva civilización
 * (o null si no tiene de dónde sacarla).
 */
export function secede(world: World, rules: Rules, civ: Civ): Civ | null {
  const rebel = rebelSystem(world, civ);
  const capital = capitalStar(world, civ);
  if (!rebel || !capital) return null;
  const { star, planet } = rebel;
  // Los que se lleva: el suyo y los más cercanos a él, nunca la capital.
  const size = secessionSize(civ.systems.length, rules);
  const taken = civ.systems
    .filter((id) => id !== capital.id)
    .map((id) => ({ id, s: findBody(world, id) }))
    .filter((o): o is { id: number; s: Body } => !!o.s)
    .sort(
      (a, b) =>
        Math.hypot(a.s.x - star.x, a.s.y - star.y) - Math.hypot(b.s.x - star.x, b.s.y - star.y),
    )
    .slice(0, size)
    .map((o) => o.id);
  const child = newCiv(world, rules, planet, star);
  child.race = civ.race;
  const from = stageIndex(rules.life.civFrom, rules);
  child.stage = Math.max(from, civ.stage - rules.life.expansion.secession.stageDrop);
  child.systems = [];
  for (const id of taken) {
    for (const p of civPlanets(world, civ).filter((q) => q.hostId === id)) {
      leavePlanet(world, p, civ.id, child, 'seceded');
    }
    civ.systems = civ.systems.filter((s) => s !== id);
    // La natal de la nueva va primero.
    if (id === star.id) child.systems.unshift(id);
    else child.systems.push(id);
  }
  civ.stableYears = 0;
  emit(world, {
    type: 'civ_seceded',
    civId: child.id,
    fromId: civ.id,
    name: child.name,
    from: civ.name,
    starId: star.id,
    star: displayName(star),
    planetId: planet.id,
    planet: planetName(planet),
    systems: child.systems.length,
    x: star.x,
    y: star.y,
  });
  return child;
}

/** Cada comprobación de la vida, tras la expansión: los imperios grandes pueden partirse. */
export function updateSecession(world: World, rules: Rules, years: number): void {
  for (const civ of [...world.civs]) {
    const chance = secessionChance(civ.systems.length, years, rules);
    if (chance <= 0) continue;
    const roll = seededRandom(hashSeed(world.rng.seed, civ.id, world.year, SECESSION_SALT))();
    if (roll < chance) secede(world, rules, civ);
  }
}
