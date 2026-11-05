// Expansión y conflicto de las civilizaciones (sección 7 del GDD):
// - Espacial: coloniza los planetas de sus sistemas, uno cada colonyEveryMy (`civ_claimed`).
// - Interestelar: reclama un sistema con un planeta que colonizar (o con vida propia) a reachCells o
//   menos cada claimEveryMy.
//   Si ya es de otra (no aliada), hay guerra (`war`).
// - Electrónica: detecta a las vecinas de su mismo sistema; se alían (`alliance`) o pelean.
// La perdedora de una guerra pierde ese sistema (sus planetas pasan a la ganadora) o desaparece si
// no le queda ninguno. Todo el azar sale del generador del mundo. Nada aquí dibuja.
import { allianceChance, civBias, hasAbility, resolveWar } from '../rules/civs';
import { scorching } from '../rules/exodus';
import { raceOf, raceTolerates } from '../rules/races';
import type { Rules } from '../rules/config';
import { displayName, isAliveStar, type Body } from './bodies';
import { civPlanets, killCiv, leavePlanet, planetCivIds, type Civ } from './civ';
import { endLife } from './lifeState';
import {
  findPlanet,
  inFallout,
  planetClimate,
  planetName,
  rememberPlanet,
  type Planet,
} from './planets';
import { nextRandom } from './rng';
import { meetPlanetmates, rollSettle, settle, settleTarget, sharePlanet } from './sharedPlanets';
import { emit, findBody, type World } from './state';

/** Planetas de la civilización alrededor de una estrella. */
function planetsAt(world: World, civ: Civ, starId: number): Planet[] {
  return civPlanets(world, civ).filter((p) => p.hostId === starId);
}

/** ¿Podría vivir alguien ahí? (tipo de vida, zona templada y sin radiación de una guerra). */
export function isHabitable(world: World, p: Planet, host: Body, rules: Rules): boolean {
  return (
    rules.life.types.includes(p.type) &&
    planetClimate(p, host, rules).temperate &&
    !inFallout(world, p)
  );
}

/** La civilización que tiene ese sistema (si alguna). */
export function ownerOf(world: World, starId: number): Civ | undefined {
  return world.civs.find((c) => c.systems.includes(starId));
}

/** Pone una colonia de la civilización en un planeta vacío. */
export function colonize(world: World, civ: Civ, p: Planet, host: Body, kind: string): void {
  p.life = {
    stage: civ.stage,
    stageYears: 0,
    origin: 'colony',
    civId: civ.id,
    since: world.year,
  };
  rememberPlanet(p, { year: world.year, kind: 'life', value: 'colony', who: civ.name });
  if (!civ.systems.includes(host.id)) civ.systems.push(host.id);
  emit(world, {
    type: 'civ_claimed',
    civId: civ.id,
    kind,
    starId: host.id,
    planetId: p.id,
    name: civ.name,
    systems: civ.systems.length,
    star: displayName(host),
    planet: planetName(p),
    how: 'colony',
    x: host.x,
    y: host.y,
  });
}

/**
 * La civilización pierde un sistema. Con `winner`, sus planetas de ahí pasan a la ganadora; sin
 * ella (Plaga), mueren. Si no le queda ningún sistema o planeta, desaparece.
 */
export function loseSystem(
  world: World,
  rules: Rules,
  civ: Civ,
  starId: number,
  cause: string,
  winner?: Civ,
): void {
  civ.systems = civ.systems.filter((id) => id !== starId);
  for (const p of planetsAt(world, civ, starId)) {
    // Con ganadora, el planeta (y sus ciudades) pasa a ella; si no, se va o se acaba su vida.
    if (winner) leavePlanet(world, p, civ.id, winner);
    else if (planetCivIds(p).length > 1) leavePlanet(world, p, civ.id);
    else endLife(world, rules, p, cause);
  }
  if (winner && !winner.systems.includes(starId)) winner.systems.push(starId);
  if (
    world.civs.includes(civ) &&
    (civ.systems.length === 0 || civPlanets(world, civ).length === 0)
  ) {
    killCiv(world, rules, civ, cause);
  }
}

/**
 * Guerra por un sistema. Gana la favorita (etapa, luego sistemas) salvo sorpresa. Si gana la
 * atacante, se queda el sistema; si pierde y era una guerra entre vecinas, lo pierde ella. Con
 * `planetId` es una guerra por ese planeta (las dos viven en él): la perdedora solo lo pierde a
 * él y, si era el último que tenía, desaparece.
 */
export function war(
  world: World,
  rules: Rules,
  attacker: Civ,
  defender: Civ,
  starId: number,
  kind: 'interstellar' | 'neighbors',
  planetId?: number,
): Civ {
  const a = { stage: attacker.stage, systems: attacker.systems.length };
  const b = { stage: defender.stage, systems: defender.systems.length };
  const won = resolveWar(a, b, nextRandom(world.rng), rules);
  const [winner, loser] = won === 'a' ? [attacker, defender] : [defender, attacker];
  const host = findBody(world, starId);
  const loserHadSystem = loser.systems.includes(starId);
  const planet = planetId === undefined ? undefined : findPlanet(world, planetId);
  emit(world, {
    type: 'war',
    kind,
    attackerId: attacker.id,
    defenderId: defender.id,
    winnerId: winner.id,
    loserId: loser.id,
    starId,
    names: [attacker.name, defender.name],
    winner: winner.name,
    loser: loser.name,
    star: host ? displayName(host) : undefined,
    ...(planet ? { planetId: planet.id, planet: planetName(planet), onPlanet: true } : {}),
    x: host?.x,
    y: host?.y,
  });
  if (planet) {
    leavePlanet(world, planet, loser.id, winner);
    if (world.civs.includes(loser) && civPlanets(world, loser).length === 0) {
      killCiv(world, rules, loser, 'war');
    }
  } else if (loserHadSystem) {
    loseSystem(world, rules, loser, starId, 'war', winner);
  }
  winner.stableYears = 0;
  return winner;
}

/** Vecinas en el mismo sistema: al detectarse, se alían o pelean (allianceChance). */
function meetNeighbors(world: World, rules: Rules, civ: Civ): void {
  if (!hasAbility(civ.stage, 'detect', rules)) return;
  const mine = new Set(civPlanets(world, civ).map((p) => p.hostId));
  for (const other of [...world.civs]) {
    if (other === civ || civ.met.includes(other.id) || !world.civs.includes(civ)) continue;
    const shared = civPlanets(world, other).find((p) => mine.has(p.hostId))?.hostId;
    if (shared === undefined) continue;
    // Las que comparten planeta lo resuelven en él (sharedPlanets.ts).
    if (sharePlanet(world, civ, other)) continue;
    civ.met.push(other.id);
    other.met.push(civ.id);
    const chance = allianceChance(
      civBias(civ.personality, civ.race, rules),
      civBias(other.personality, other.race, rules),
      rules,
    );
    if (nextRandom(world.rng) < chance) {
      civ.allies.push(other.id);
      other.allies.push(civ.id);
      const host = findBody(world, shared);
      emit(world, {
        type: 'alliance',
        ids: [civ.id, other.id],
        names: [civ.name, other.name],
        starId: shared,
        star: host ? displayName(host) : undefined,
        x: host?.x,
        y: host?.y,
      });
    } else {
      war(world, rules, civ, other, shared, 'neighbors');
    }
  }
}

/** Espacial: un planeta vacío de sus sistemas cada colonyEveryMy. */
function updateColonies(world: World, rules: Rules, civ: Civ, years: number): void {
  if (!hasAbility(civ.stage, 'colonize', rules)) return;
  const e = rules.life.expansion;
  civ.colonyYears += years;
  const pace = civBias(civ.personality, civ.race, rules).expansionPace;
  if (civ.colonyYears < e.colonyEveryMy * 1e6 * pace) return;
  civ.colonyYears = 0;
  for (const starId of civ.systems) {
    const host = findBody(world, starId);
    if (!host || !isAliveStar(host)) continue;
    const target = preferClimate(
      civ,
      host,
      rules,
      world.planets
        .filter((p) => p.hostId === starId && colonizable(world, p, rules))
        .sort((a, b) => a.distance - b.distance),
    )[0];
    if (target) {
      colonize(world, civ, target, host, 'planet');
      return;
    }
  }
}

/** Distancia (celdas) de una estrella al sistema más cercano de la civilización. */
function reachTo(world: World, civ: Civ, star: Body): number {
  let best = Infinity;
  for (const id of civ.systems) {
    const s = findBody(world, id);
    if (s) best = Math.min(best, Math.hypot(s.x - star.x, s.y - star.y));
  }
  return best;
}

/**
 * ¿Se puede poner una colonia en este planeta? Vacío, de un tipo de colonyTypes, sin radiación y
 * sin abrasar (por encima de life.exodus.domeMaxK ni las cúpulas aguantan: moriría enseguida).
 */
export function colonizable(world: World, p: Planet, rules: Rules): boolean {
  if (p.life || !rules.life.expansion.colonyTypes.includes(p.type) || inFallout(world, p)) {
    return false;
  }
  const host = findBody(world, p.hostId);
  return !host || !scorching(planetClimate(p, host, rules).tempK, rules);
}

/**
 * Lo que hace interesante un sistema para reclamarlo: un planeta vacío donde poner una colonia
 * (antes uno habitable, luego el más cercano a la estrella; las colonias viven en cúpulas) o, si
 * no hay, uno con vida propia que se queda sin tocar. null si no tiene nada de eso.
 */
export function claimTarget(world: World, star: Body, rules: Rules, civ?: Civ): Planet | null {
  const planets = world.planets
    .filter((p) => p.hostId === star.id)
    .sort((a, b) => a.distance - b.distance);
  const empty = preferClimate(
    civ,
    star,
    rules,
    planets.filter((p) => colonizable(world, p, rules)),
  );
  return (
    empty.find((p) => isHabitable(world, p, star, rules)) ??
    empty[0] ??
    planets.find((p) => p.life) ??
    null
  );
}

/**
 * Los planetas en el clima de su raza (data/races.json) primero; el resto, en el mismo orden.
 * Sin civilización, la lista tal cual.
 */
export function preferClimate(
  civ: Civ | undefined,
  host: Body,
  rules: Rules,
  planets: Planet[],
): Planet[] {
  if (!civ) return planets;
  const race = raceOf(civ.race);
  const fits = (p: Planet) => raceTolerates(race, planetClimate(p, host, rules).tempK);
  return [...planets.filter(fits), ...planets.filter((p) => !fits(p))];
}

/** Interestelar: el sistema más cercano a su alcance con algo que reclamar, cada claimEveryMy. */
function updateClaims(world: World, rules: Rules, civ: Civ, years: number): void {
  if (!hasAbility(civ.stage, 'claim', rules)) return;
  const e = rules.life.expansion;
  civ.claimYears += years;
  const pace = civBias(civ.personality, civ.race, rules).expansionPace;
  if (civ.claimYears < e.claimEveryMy * 1e6 * pace) return;
  civ.claimYears = 0;
  let best: { star: Body; planet: Planet; d: number } | null = null;
  for (const star of world.bodies) {
    if (!isAliveStar(star) || civ.systems.includes(star.id)) continue;
    const owner = ownerOf(world, star.id);
    if (owner && civ.allies.includes(owner.id)) continue;
    const d = reachTo(world, civ, star);
    if (d > e.reachCells || (best && d >= best.d)) continue;
    const planet = claimTarget(world, star, rules, civ);
    if (planet) best = { star, planet, d };
  }
  if (!best) return;
  const owner = ownerOf(world, best.star.id);
  if (owner) {
    // A veces, en vez de pelear por el sistema, se asienta junto a la dueña en su planeta.
    const home = settleTarget(world, owner, best.star.id);
    if (home && rollSettle(world, rules, civ, best.star.id)) settle(world, civ, home, best.star);
    else war(world, rules, civ, owner, best.star.id, 'interstellar');
    return;
  }
  if (best.planet.life) {
    // Ya hay vida propia (microbios, animales): reclama el sistema sin tocarla.
    civ.systems.push(best.star.id);
    emit(world, {
      type: 'civ_claimed',
      civId: civ.id,
      kind: 'system',
      starId: best.star.id,
      planetId: null,
      name: civ.name,
      systems: civ.systems.length,
      star: displayName(best.star),
      how: 'native',
      x: best.star.x,
      y: best.star.y,
    });
  } else {
    colonize(world, civ, best.planet, best.star, 'system');
  }
}

/**
 * Sus sistemas: dentro los de todos sus planetas; fuera los de estrellas que ya no existen y los
 * que se ha quedado sin presencia: ningún planeta suyo y ninguna vida propia que proteger (la que
 * había cuando lo reclamó sin tocarla). Perder uno así es `civ_abandoned`.
 */
export function tidySystems(world: World, civ: Civ): void {
  const mine = civPlanets(world, civ);
  for (const p of mine) {
    if (!civ.systems.includes(p.hostId)) civ.systems.push(p.hostId);
  }
  civ.systems = civ.systems.filter((id) => {
    const star = findBody(world, id);
    if (!star) return false;
    if (mine.some((p) => p.hostId === id)) return true;
    if (world.planets.some((p) => p.hostId === id && p.life)) return true;
    emit(world, {
      type: 'civ_abandoned',
      civId: civ.id,
      starId: id,
      name: civ.name,
      x: star.x,
      y: star.y,
    });
    return false;
  });
}

/** Cada comprobación de la vida: las de un mismo planeta, vecinas, colonias y reclamaciones. */
export function updateExpansion(world: World, rules: Rules, years: number): void {
  meetPlanetmates(world, rules);
  for (const civ of [...world.civs]) {
    if (!world.civs.includes(civ)) continue;
    tidySystems(world, civ);
    meetNeighbors(world, rules, civ);
    if (!world.civs.includes(civ)) continue;
    updateColonies(world, rules, civ, years);
    updateClaims(world, rules, civ, years);
  }
}

/** Sistemas colonizados: los que no son el natal y donde tiene algún planeta. */
export function colonizedSystems(world: World, civ: Civ): number {
  const home = world.planets.find((p) => p.id === civ.homeId)?.hostId ?? civ.systems[0];
  const hosts = new Set(civPlanets(world, civ).map((p) => p.hostId));
  hosts.delete(home!);
  return hosts.size;
}

/** La civilización con más sistemas colonizados (para el logro Colonos de las estrellas). */
export function mostColonizedSystems(world: World): number {
  return world.civs.reduce((m, c) => Math.max(m, colonizedSystems(world, c)), 0);
}

/** Sistemas de la civilización más grande (para el logro Imperio). */
export function biggestCivSystems(world: World): number {
  return world.civs.reduce((m, c) => Math.max(m, c.systems.length), 0);
}
