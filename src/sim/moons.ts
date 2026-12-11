// Lunas como cuerpos (fase 10, anexo 1 § 2). Una luna es un Planet más con `hostPlanetId`: así
// la vida, la superficie, las fichas y los poderes la tratan igual sin duplicar código. Viven en
// `world.moons` (no en world.planets, que recorren las órbitas, los choques y los recuentos) y
// sus ids van aparte (moonIds.ts). Su azar es propio del planeta: no mueve el del mundo.
// Reglas puras en src/rules/moons.ts; sus tipos, en MOON_TYPES de rules/planetTypes/registry.ts.
import type { Rules } from '../rules/config';
import { hashSeed, seededRandom } from '../rules/names';
import {
  bigMoonMass,
  makeMoons,
  moonBars,
  moonCount,
  moonDistanceKm,
  moonOrbitDays,
  moonOrbitRadii,
  type MoonSeed,
} from '../rules/moons';
import { planetRadius } from '../rules/planetSizes';
import { iceLineAU } from '../rules/planets';
import { classifyPlanet } from '../rules/planetTypes/registry';
import type { Body } from './bodies';
import { MOON_ID_BASE } from './moonIds';
import { massOf } from './planetSize';
import { dropMoonsOf, planetFacts, reclassify, rememberPlanet, type Planet } from './planets';
import { emit, findBody, type World } from './state';

export { MOON_ID_BASE };

const MOON_SALT = 0x4d4f4f4e;

/** Las lunas de un planeta, de dentro afuera. */
export function moonsOf(world: World, planetId: number): Planet[] {
  return world.moons
    .filter((m) => m.hostPlanetId === planetId)
    .sort((a, b) => a.moon!.orbit - b.moon!.orbit);
}

export function isMoon(p: Planet): boolean {
  return p.hostPlanetId !== undefined;
}

/** El azar de las lunas de un planeta: semilla fija de la partida + id del planeta. */
export function moonRandom(mapSeed: number, planetId: number): () => number {
  return seededRandom(hashSeed(mapSeed, planetId, MOON_SALT));
}

/** Son heladas las de un gigante más allá de la línea de hielo con la que nació. */
export function bornIcy(
  host: Pick<Planet, 'cls' | 'distance' | 'baseLuminosity'>,
  rules: Rules,
): boolean {
  return host.cls === 'giant' && host.distance >= iceLineAU(host.baseLuminosity, rules);
}

/** Una luna nueva de `host` (sin tipo todavía: lo pone quien la apunta, con su estrella). */
export function moonBody(
  host: Planet,
  seed: MoonSeed,
  id: number,
  year: number,
  big = false,
): Planet {
  return {
    id,
    hostId: host.hostId,
    hostPlanetId: host.id,
    name: '',
    cls: 'rocky',
    type: '',
    distance: host.distance,
    angle: seed.angle,
    baseLuminosity: host.baseLuminosity,
    mass: seed.mass,
    bars: seed.bars,
    elements: [...host.elements],
    heat: 0,
    radioactive: false,
    uraniumSince: null,
    bornYear: year,
    hostPhase: host.hostPhase,
    history: [],
    life: null,
    stableYears: 0,
    lastCatastrophe: null,
    rings: false,
    moltenSince: null,
    impactHeatK: 0,
    ...(host.circumbinary ? { circumbinary: true } : {}),
    moon: {
      orbit: seed.orbit,
      tide: seed.tide,
      ocean: seed.ocean,
      ...(big ? { big: true } : {}),
      ...(host.cls === 'giant' ? { giant: true } : {}),
    },
  };
}

/** Las `count` lunas de `host` como cuerpos, con ids desde `firstId` (la migración también). */
export function buildMoons(
  host: Planet,
  count: number,
  icy: boolean,
  mapSeed: number,
  firstId: number,
  year: number,
): Planet[] {
  const seeds = makeMoons(host, count, icy, moonRandom(mapSeed, host.id));
  return seeds.map((s, i) => moonBody(host, s, firstId + i, year));
}

/** Pone el tipo de una luna recién hecha y apunta su nacimiento. */
function settle(world: World, rules: Rules, m: Planet, star: Body): void {
  m.type = classifyPlanet(planetFacts(m, star, rules), rules);
  m.hostPhase = star.phase;
  rememberPlanet(m, { year: world.year, kind: 'born', value: m.type });
}

function addMoon(world: World, rules: Rules, m: Planet, host: Planet, star: Body): void {
  settle(world, rules, m, star);
  world.moons.push(m);
  emit(world, {
    type: 'moon_born',
    id: m.id,
    planetId: host.id,
    hostId: star.id,
    moonType: m.type,
    tide: m.moon!.tide,
    big: m.moon!.big === true,
    x: star.x,
    y: star.y,
  });
}

/**
 * Las lunas con las que nace un planeta (`moon_born` por cada una). `roll` es la tirada del mundo
 * que antes daba el número de lunas: el número sale de ella; todo lo demás, de su semilla.
 */
export function bornMoons(
  world: World,
  rules: Rules,
  host: Planet,
  star: Body,
  roll: number,
): Planet[] {
  const count = moonCount(host.type, host.cls, roll);
  if (count <= 0) return [];
  const moons = buildMoons(
    host,
    count,
    bornIcy(host, rules),
    world.mapSeed,
    world.nextMoonId,
    world.year,
  );
  world.nextMoonId += moons.length;
  for (const m of moons) addMoon(world, rules, m, host, star);
  return moons;
}

/** La luna grande que deja un choque medio (`moon_formed` lo emite el choque). */
export function addBigMoon(world: World, rules: Rules, host: Planet, star: Body): Planet {
  const rnd = moonRandom(world.mapSeed, world.nextMoonId);
  const index = moonsOf(world, host.id).length;
  const seed: MoonSeed = {
    orbit: moonOrbitRadii(index, rnd()),
    angle: rnd() * Math.PI * 2,
    tide: 'none',
    ocean: false,
    mass: bigMoonMass(host.mass ?? 1),
    bars: moonBars(host.bars, false),
  };
  const m = moonBody(host, seed, world.nextMoonId++, world.year, true);
  addMoon(world, rules, m, host, star);
  return m;
}

/** Al juntarse dos planetas, el que queda se lleva las lunas del otro. */
export function adoptMoons(world: World, from: Planet, to: Planet): void {
  for (const m of world.moons) if (m.hostPlanetId === from.id) m.hostPlanetId = to.id;
}

/** Lo que tarda una luna en dar la vuelta a su planeta (días) y a qué distancia gira (km). */
export function moonOrbitOf(
  world: World,
  rules: Rules,
  moon: Planet,
): { days: number; km: number; host: Planet } | null {
  if (!moon.moon || moon.hostPlanetId === undefined) return null;
  const host = world.planets.find((p) => p.id === moon.hostPlanetId);
  if (!host) return null;
  const mass = massOf(host, rules);
  const radius = planetRadius(host.cls, mass, rules);
  return {
    days: moonOrbitDays(moon.moon.orbit, radius, mass),
    km: moonDistanceKm(moon.moon.orbit, radius),
    host,
  };
}

/** Cuántas lunas tiene (para la ficha y los avisos). */
export function moonCountOf(world: World, planetId: number): number {
  let n = 0;
  for (const m of world.moons) if (m.hostPlanetId === planetId) n++;
  return n;
}

/**
 * Cada paso: cada luna sigue a su planeta (estrella, distancia, luz con que nació) y mira su tipo.
 * Las que no tienen tipo (las de la migración) lo reciben sin aviso; si su planeta ya no está,
 * se pierden.
 */
export function updateMoons(world: World, rules: Rules): void {
  if (world.moons.length === 0) return;
  const hosts = new Map(world.planets.map((p) => [p.id, p]));
  for (const m of [...world.moons]) {
    const host = hosts.get(m.hostPlanetId!);
    const star = host && findBody(world, host.hostId);
    if (!host || !star) {
      dropMoonsOf(world, m.hostPlanetId!, 'host_lost');
      continue;
    }
    m.hostId = host.hostId;
    m.distance = host.distance;
    m.baseLuminosity = host.baseLuminosity;
    followGiant(m, host);
    if (host.circumbinary) m.circumbinary = true;
    else delete m.circumbinary;
    if (m.type === '') settle(world, rules, m, star);
    else reclassify(world, rules, m, star);
  }
}

/** Tras cargar una partida: las lunas sin tipo (las que hizo la migración) lo reciben ya. */
export function settleLoadedMoons(world: World, rules: Rules): void {
  for (const m of world.moons) {
    if (m.type !== '') continue;
    const host = world.planets.find((p) => p.id === m.hostPlanetId);
    const star = host && findBody(world, host.hostId);
    if (host) followGiant(m, host);
    if (star) settle(world, rules, m, star);
  }
}

/** Si su planeta es un gigante (de él depende que pueda ser templada). */
function followGiant(m: Planet, host: Planet): void {
  if (!m.moon) return;
  if (host.cls === 'giant') m.moon.giant = true;
  else delete m.moon.giant;
}

/** ¿Tiene su planeta una luna grande? (sus mareas aceleran la vida, `lifePace`). */
export function hasBigMoon(world: World, planetId: number): boolean {
  return world.moons.some((m) => m.hostPlanetId === planetId && m.moon?.big === true);
}
