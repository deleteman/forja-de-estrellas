// Planetas errantes (extra de la fase 4): los expulsados cruzan el mapa en línea recta. Una
// estrella viva que lo tiene dentro de su gravedad entera (`fullGravityCells`, crece con su masa)
// lo captura y lo pone en una órbita libre al azar (`planet_captured`); un agujero negro a
// `rogues.captureCells` o menos se lo traga; si sale del mapa, se pierde (`rogue_lost`).
// La gravedad no los desvía: es una simplificación para que se puedan seguir con la vista.
import type { Rules } from '../rules/config';
import { hashSeed, seededRandom } from '../rules/names';
import { fullGravityCells, gravityMass } from '../rules/physics';
import { luminosityForMass, orbitSlots } from '../rules/planets';
import { displayName, isAliveStar, type Body } from './bodies';
import {
  planetName,
  planetsOf,
  reclassify,
  rememberPlanet,
  type Planet,
  type Rogue,
} from './planets';
import { nextRandom } from './rng';
import { sameSystem } from './starSystems';
import { emit, findBody, type World } from './state';

/** Sal de la semilla propia de la órbita de captura (no mueve el azar del mundo). */
const ORBIT_SALT = 7331;

/**
 * La órbita de un planeta capturado: una de las libres al azar (`rnd`), movida hasta ± `jitter`.
 * Una órbita está libre si no hay otro planeta a menos de media separación entre órbitas (en
 * escala logarítmica). Si no queda ninguna libre, la más separada de las ocupadas.
 */
export function freeOrbit(slots: number[], taken: number[], rnd: () => number, jitter = 0): number {
  const gapOf = (d: number) =>
    taken.length === 0 ? Infinity : Math.min(...taken.map((t) => Math.abs(Math.log(d / t))));
  const half = slots.length > 1 ? Math.abs(Math.log(slots[1]! / slots[0]!)) / 2 : 0;
  const free = slots.filter((d) => gapOf(d) >= half);
  let pick: number;
  if (free.length > 0) {
    pick = free[Math.min(free.length - 1, Math.floor(rnd() * free.length))]!;
  } else {
    pick = slots.reduce((best, d) => (gapOf(d) > gapOf(best) ? d : best), slots[0]!);
  }
  return pick * (1 + (rnd() * 2 - 1) * jitter);
}

/** Una estrella captura al errante: entra en su sistema en una órbita libre. */
function capture(world: World, rules: Rules, r: Rogue, star: Body): void {
  const p: Planet = r.planet;
  const L = luminosityForMass(star.mass, rules);
  p.hostId = star.id;
  p.baseLuminosity = L;
  const rnd = seededRandom(hashSeed(world.rng.seed, p.id, star.id, world.year, ORBIT_SALT));
  p.distance = freeOrbit(
    orbitSlots(L, rules),
    planetsOf(world, star.id).map((q) => q.distance),
    rnd,
    rules.planets.spacingJitter,
  );
  p.angle = nextRandom(world.rng) * Math.PI * 2;
  p.hostPhase = star.phase;
  world.planets.push(p);
  // Sus lunas vuelven a girar a su alrededor (updateMoons las pone al día con su nueva estrella).
  if (r.moons) world.moons.push(...r.moons);
  rememberPlanet(p, { year: world.year, kind: 'captured', value: displayName(star) });
  reclassify(world, rules, p, star, 'captured');
  emit(world, {
    type: 'planet_captured',
    id: p.id,
    hostId: star.id,
    fromId: r.fromId,
    planetType: p.type,
    name: planetName(p),
    star: displayName(star),
    x: star.x,
    y: star.y,
  });
}

/** Hasta dónde captura errantes una estrella: su gravedad entera. */
export function captureReach(star: Body, rules: Rules): number {
  return fullGravityCells(gravityMass(star, rules), rules);
}

/** Cada paso: los errantes avanzan y se encuentran (o no) con alguien. */
export function updateRogues(world: World, rules: Rules): void {
  if (world.rogues.length === 0) return;
  const { speed, captureCells } = rules.planets.rogues;
  const { cols, rows } = world.gas;
  world.rogues = world.rogues.filter((r) => {
    r.x += r.dx * speed;
    r.y += r.dy * speed;
    // En el infinito no hay borde: se pierde lejos de todo (sim/void.ts).
    const out = !world.gas.infinite && (r.x < 0 || r.y < 0 || r.x >= cols || r.y >= rows);
    if (out) {
      emit(world, {
        type: 'rogue_lost',
        id: r.planet.id,
        name: planetName(r.planet),
        x: r.x,
        y: r.y,
      });
      return false;
    }
    // El agujero negro se lo traga si pasa muy cerca; si no, lo captura la estrella viva más
    // cercana de las que lo tienen dentro de su gravedad entera.
    let hole: Body | null = null;
    let host: Body | null = null;
    let hostD = Infinity;
    // Su estrella y las de su sistema no lo recuperan: salir despedido es salir del sistema.
    const from = findBody(world, r.fromId);
    for (const b of world.bodies) {
      if (b.id === r.fromId || (from && sameSystem(b, from))) continue;
      const d = Math.hypot(b.x - r.x, b.y - r.y);
      if (b.phase === 'black_hole') {
        if (d <= captureCells) {
          hole = b;
          break;
        }
      } else if (isAliveStar(b) && d < hostD && d <= captureReach(b, rules)) {
        host = b;
        hostD = d;
      }
    }
    if (hole) {
      emit(world, {
        type: 'planet_destroyed',
        id: r.planet.id,
        hostId: null,
        planetType: r.planet.type,
        name: planetName(r.planet),
        cause: 'black_hole',
        hasLife: false,
        civId: null,
        lifeStageIndex: null,
        x: hole.x,
        y: hole.y,
      });
      return false;
    }
    if (host) {
      capture(world, rules, r, host);
      return false;
    }
    return true;
  });
}
