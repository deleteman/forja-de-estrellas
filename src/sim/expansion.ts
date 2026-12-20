// Expansión y conflicto de las civilizaciones (sección 7 del GDD):
// - Espacial: coloniza los planetas de sus sistemas, uno cada colonyEveryMy (`civ_claimed`).
// - Interestelar: cada claimEveryMy lanza una nave al sistema más cercano con un planeta que
//   colonizar (o con vida propia), sin límite de alcance (sim/ships.ts); al llegar lo reclama.
//   Si ya es de otra (no aliada), hay guerra (`war`).
// - Electrónica: detecta a las vecinas de su mismo sistema; se alían (`alliance`) o pelean.
// La perdedora de una guerra pierde ese sistema (sus planetas pasan a la ganadora) o desaparece si
// no le queda ninguno. Todo el azar sale del generador del mundo. Nada aquí dibuja.
import { allianceChance, civBias, claimIntervalYears, hasAbility, resolveWar } from '../rules/civs';
import { scorching } from '../rules/exodus';
import { raceOf, raceTolerates } from '../rules/races';
import type { Rules } from '../rules/config';
import { displayName, isAliveStar, type Body } from './bodies';
import { civPlanets, killCiv, leavePlanet, planetCivIds, type Civ } from './civ';
import { endLife } from './lifeState';
import { colonizableMoon, colonizableMoonsOf, moonTargets, placeBase, updateBases } from './moonColonies';
import {
  findPlanet,
  inFallout,
  lifeBodies,
  planetClimate,
  planetName,
  rememberPlanet,
  type Planet,
} from './planets';
import { nextRandom } from './rng';
import { meetPlanetmates, rollSettle, settle, settleTarget, sharePlanet } from './sharedPlanets';
import { fleetOf, launchShip, shipsOf, updateShips } from './ships';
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
    // Una luna de su propio planeta natal (Primer paso).
    homeMoon: p.hostPlanetId !== undefined && p.hostPlanetId === civ.homeId,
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
  opts: { roll?: number; reason?: string } = {},
): Civ {
  const a = { stage: attacker.stage, systems: attacker.systems.length };
  const b = { stage: defender.stage, systems: defender.systems.length };
  const won = resolveWar(a, b, opts.roll ?? nextRandom(world.rng), rules);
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
    ...(opts.reason ? { reason: opts.reason } : {}),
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
  // Estrellas de los planetas de cada una, una vez y no por cada pareja (con cien civilizaciones,
  // civPlanets por pareja era lo más caro del paso). Una guerra mueve planetas: se rehace.
  let hosts = hostsByCiv(world);
  for (const other of [...world.civs]) {
    if (other === civ || civ.met.includes(other.id) || !world.civs.includes(civ)) continue;
    const shared = hosts.get(other.id)?.find((h) => mine.has(h));
    if (shared === undefined) continue;
    // Las que comparten planeta lo resuelven en él (sharedPlanets.ts).
    if (sharePlanet(world, civ, other)) continue;
    civ.met.push(other.id);
    other.met.push(civ.id);
    const chance = allianceChance(
      civBias(civ.personality, civ.race, rules, civ.lean),
      civBias(other.personality, other.race, rules, other.lean),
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
      hosts = hostsByCiv(world);
    }
  }
}

/**
 * Las estrellas de los planetas de cada civilización, en el orden de world.planets (el mismo que
 * daría civPlanets(world, civ).map((p) => p.hostId)).
 */
export function hostsByCiv(world: World): Map<number, number[]> {
  const out = new Map<number, number[]>();
  for (const p of lifeBodies(world)) {
    for (const id of planetCivIds(p)) {
      const list = out.get(id);
      if (list) list.push(p.hostId);
      else out.set(id, [p.hostId]);
    }
  }
  return out;
}

/** Espacial: un planeta vacío de sus sistemas cada colonyEveryMy. */
function updateColonies(world: World, rules: Rules, civ: Civ, years: number): void {
  if (!hasAbility(civ.stage, 'colonize', rules)) return;
  const e = rules.life.expansion;
  civ.colonyYears += years;
  const pace = civBias(civ.personality, civ.race, rules, civ.lean).expansionPace;
  if (civ.colonyYears < e.colonyEveryMy * 1e6 * pace) return;
  civ.colonyYears = 0;
  // Primero las lunas: las de su planeta natal y luego las heladas de los gigantes (moonColonies.ts).
  const moon = moonTargets(world, rules, civ)[0];
  if (moon) {
    const host = findBody(world, moon.hostId)!;
    if (colonizableMoon(world, moon, rules)) colonize(world, civ, moon, host, 'planet');
    else placeBase(world, civ, moon);
    return;
  }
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
 * no hay, una luna vacía (colonizableMoon) o, si tampoco, uno con vida propia que se queda sin
 * tocar. null si no tiene nada de eso.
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
    preferClimate(civ, star, rules, colonizableMoonsOf(world, star.id, rules))[0] ??
    planets.find((p) => p.life) ??
    lifeBodies(world).find((p) => p.moon && p.hostId === star.id && p.life) ??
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

/**
 * Interestelar: cada claimEveryMy (con su ritmo y el freno de tamaño, claimIntervalYears) lanza
 * una nave al sistema más cercano con algo que reclamar, sin límite de alcance (sim/ships.ts).
 * Con todas sus naves en camino, espera a que llegue alguna.
 */
function updateClaims(world: World, rules: Rules, civ: Civ, years: number): void {
  if (!hasAbility(civ.stage, 'claim', rules)) return;
  const fleet = fleetOf(civ, rules);
  civ.claimYears += years;
  const pace = civBias(civ.personality, civ.race, rules, civ.lean).expansionPace;
  if (civ.claimYears < claimIntervalYears(fleet.claimEveryMy, pace, civ.systems.length, rules)) {
    return;
  }
  if (shipsOf(world, civ).length >= fleet.ships) return;
  if (launchShip(world, rules, civ, claimTarget)) civ.claimYears = 0;
}

/** Lo que pasa al llegar la nave: asentarse, guerra, reclamar con vida propia o colonia. */
export function claimSystem(world: World, rules: Rules, civ: Civ, star: Body, planet: Planet) {
  const owner = ownerOf(world, star.id);
  if (owner) {
    // A veces, en vez de pelear por el sistema, se asienta junto a la dueña en su planeta.
    const home = settleTarget(world, owner, star.id);
    if (home && rollSettle(world, rules, civ, star.id)) settle(world, civ, home, star);
    else war(world, rules, civ, owner, star.id, 'interstellar');
    return;
  }
  if (planet.life) {
    // Ya hay vida propia (microbios, animales): reclama el sistema sin tocarla.
    civ.systems.push(star.id);
    emit(world, {
      type: 'civ_claimed',
      civId: civ.id,
      kind: 'system',
      starId: star.id,
      planetId: null,
      name: civ.name,
      systems: civ.systems.length,
      star: displayName(star),
      how: 'native',
      x: star.x,
      y: star.y,
    });
  } else {
    colonize(world, civ, planet, star, 'system');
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
    if (lifeBodies(world).some((p) => p.hostId === id && p.life)) return true;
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
  // Las naves que llegan reclaman su sistema (o siguen hacia el siguiente).
  updateShips(world, rules, claimTarget, claimSystem);
  for (const civ of [...world.civs]) {
    if (!world.civs.includes(civ)) continue;
    tidySystems(world, civ);
    meetNeighbors(world, rules, civ);
    if (!world.civs.includes(civ)) continue;
    updateColonies(world, rules, civ, years);
    updateClaims(world, rules, civ, years);
  }
  updateBases(world, rules);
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
