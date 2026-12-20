// Varias civilizaciones en un mismo planeta (sección 7 del GDD, «Vecinos»). Llegan de tres
// maneras: nacen a la vez al llegar a civFrom (birthChance), el jugador pone otra tribu con el
// pincel, o una interestelar se asienta en un planeta ocupado de un sistema ajeno (settleChance).
// Tras meetAfterMy de convivir, cada pareja resuelve el territorio según sus personalidades: se
// alían (allianceChance) o pelean, y la perdedora pierde ese planeta (sus pueblos pasan a la
// ganadora). El azar de nacer y asentarse es propio (hashSeed): no mueve el del mundo.
import { allianceChance, civBias } from '../rules/civs';
import type { Rules } from '../rules/config';
import { lifeYears } from '../rules/life';
import { hashSeed, seededRandom } from '../rules/names';
import { displayName, type Body } from './bodies';
import { addPeople, civPlanets, createCiv, findCiv, planetCivIds, type Civ } from './civ';
import { war } from './expansion';
import { planetName, rememberPlanet, type Planet } from './planets';
import { nextRandom } from './rng';
import { emit, findBody, type World } from './state';

/** Sal distinta para cada tirada propia de este módulo. */
const BIRTH_SALT = 0x5ea7;
const SETTLE_SALT = 0x5e77;

/**
 * Tras nacer una civilización por su cuenta, a veces nacen otras a la vez en el mismo planeta
 * (de 1 a extraMax más), cada una con su nombre, bandera y personalidad al azar.
 */
export function bornTogether(world: World, rules: Rules, p: Planet, host: Body): Civ[] {
  const r = rules.life.sharedPlanet;
  const rnd = seededRandom(hashSeed(world.rng.seed, p.id, world.year, BIRTH_SALT));
  if (r.extraMax < 1 || rnd() >= r.birthChance) return [];
  const extra = 1 + Math.min(r.extraMax - 1, Math.floor(rnd() * r.extraMax));
  const born: Civ[] = [];
  for (let i = 0; i < extra; i++) {
    const civ = createCiv(world, rules, p, host, { tile: null });
    if (civ) born.push(civ);
  }
  return born;
}

/** ¿Se asienta en un planeta ocupado (en vez de pelear por el sistema)? Tirada propia. */
export function rollSettle(world: World, rules: Rules, civ: Civ, starId: number): boolean {
  const rnd = seededRandom(hashSeed(world.rng.seed, civ.id, starId, world.year, SETTLE_SALT));
  return rnd() < rules.life.sharedPlanet.settleChance;
}

/** El planeta de `owner` en ese sistema donde asentarse: el más cercano a la estrella. */
export function settleTarget(world: World, owner: Civ, starId: number): Planet | undefined {
  return civPlanets(world, owner)
    .filter((p) => p.hostId === starId)
    .sort((a, b) => a.distance - b.distance)[0];
}

/** La civilización se asienta en un planeta donde ya vive otra, como un pueblo más. */
export function settle(world: World, civ: Civ, p: Planet, host: Body): void {
  addPeople(world, p, civ.id, null);
  if (!civ.systems.includes(host.id)) civ.systems.push(host.id);
  rememberPlanet(p, { year: world.year, kind: 'life', value: 'settlers', who: civ.name });
  emit(world, {
    type: 'civ_claimed',
    civId: civ.id,
    kind: 'system',
    how: 'settled',
    starId: host.id,
    planetId: p.id,
    name: civ.name,
    systems: civ.systems.length,
    star: displayName(host),
    planet: planetName(p),
    x: host.x,
    y: host.y,
  });
}

/** ¿Viven las dos en algún mismo planeta? */
export function sharePlanet(world: World, a: Civ, b: Civ): boolean {
  return world.planets.some((p) => {
    const ids = planetCivIds(p);
    return ids.includes(a.id) && ids.includes(b.id);
  });
}

/** Desde cuándo vive la civilización en el planeta (la que manda sin pueblos: desde la vida). */
function livesSince(p: Planet, civId: number): number {
  const people = p.life?.peoples?.find((pp) => pp.civId === civId);
  return people?.since ?? p.life?.since ?? 0;
}

/**
 * Las de un mismo planeta que llevan meetAfterMy conviviendo resuelven el territorio: si no se
 * conocían, se alían con allianceChance (sus personalidades) o pelean; si ya se conocían sin ser
 * aliadas, pelean. La guerra es por ese planeta: la perdedora lo deja (o desaparece si era el
 * último).
 */
export function meetPlanetmates(world: World, rules: Rules): void {
  const wait = lifeYears(rules.life.sharedPlanet.meetAfterMy, rules);
  for (const p of [...world.planets]) {
    const host = findBody(world, p.hostId);
    if (!host) continue;
    const ids = planetCivIds(p);
    for (let i = 0; i < ids.length; i++) {
      for (let j = i + 1; j < ids.length; j++) {
        const a = findCiv(world, ids[i]);
        const b = findCiv(world, ids[j]);
        // Lo de antes pudo cambiar el planeta (una guerra): solo las que siguen en él.
        const now = planetCivIds(p);
        if (!a || !b || !now.includes(a.id) || !now.includes(b.id)) continue;
        if (a.allies.includes(b.id)) continue;
        const since = Math.max(livesSince(p, a.id), livesSince(p, b.id));
        if (world.year - since < wait) continue;
        resolveTerritory(world, rules, p, host, a, b);
      }
    }
  }
}

function resolveTerritory(world: World, rules: Rules, p: Planet, host: Body, a: Civ, b: Civ): void {
  const knew = a.met.includes(b.id);
  if (!knew) {
    a.met.push(b.id);
    b.met.push(a.id);
    const chance = allianceChance(
      civBias(a.personality, a.race, rules, a.lean),
      civBias(b.personality, b.race, rules, b.lean),
      rules,
    );
    if (nextRandom(world.rng) < chance) {
      a.allies.push(b.id);
      b.allies.push(a.id);
      emit(world, {
        type: 'alliance',
        ids: [a.id, b.id],
        names: [a.name, b.name],
        starId: host.id,
        planetId: p.id,
        onPlanet: true,
        star: displayName(host),
        planet: planetName(p),
        x: host.x,
        y: host.y,
      });
      return;
    }
  }
  // Ataca la que llegó después.
  war(world, rules, b, a, host.id, 'neighbors', p.id);
}
