// Poderes sobre lunas (fase 10, anexo 1 § 2): Empujar una luna fuera de su planeta la vuelve un
// planeta del sistema (o un errante, si sale del todo), lanzarla contra su planeta es un choque de
// golpe medio sin luna nueva y, si es helada y llega a la zona templada, se deshiela en un mundo
// oceánico en `powers.thawMy` M años. Reutiliza movePlanet y los choques de impacts.ts.
import type { Rules } from '../rules/config';
import { MOONS, thawChillK, thawsInWarmth, thawYears } from '../rules/moons';
import { impactForce } from '../rules/planetImpacts';
import { isTemperate, planetTemp } from '../rules/planets';
import {
  findPlanet,
  inImpact,
  movePlanet,
  planetFacts,
  planetName,
  reclassify,
  rememberPlanet,
  type Impact,
  type MoveOutcome,
  type Planet,
} from './planets';
import { emit, findBody, type World } from './state';

/** Lo que pasa al soltar una luna empujada: sus resultados de planeta más el choque con el suyo. */
export type MoonMoveOutcome = MoveOutcome | 'crash';

/** Lanza la luna contra su planeta: un choque que llega en segundos reales (advanceImpacts). */
export function crashMoon(world: World, moon: Planet): MoonMoveOutcome {
  const target = moon.hostPlanetId !== undefined ? findPlanet(world, moon.hostPlanetId) : undefined;
  if (!target || !moon.moon) return 'busy';
  if (inImpact(world, moon) || inImpact(world, target)) return 'busy';
  const host = findBody(world, target.hostId);
  const impact: Impact = {
    id: world.nextImpactId++,
    hostId: target.hostId,
    strikerId: moon.id,
    targetId: target.id,
    fromDistance: target.distance,
    toDistance: target.distance,
    targetAngle: target.angle,
    force: impactForce(target.distance, target.distance),
    seconds: 0,
    outcome: null,
    forced: { outcome: 'moon_crash', level: MOONS.powers.crashLevel },
  };
  world.impacts.push(impact);
  emit(world, {
    type: 'planet_launched',
    id: moon.id,
    targetId: target.id,
    hostId: target.hostId,
    force: impact.force,
    moon: true,
    x: host?.x,
    y: host?.y,
  });
  return 'crash';
}

/** ¿Llegaría helada a la zona templada a `distanceAU`? (entonces se deshiela poco a poco). */
function thawsAt(world: World, rules: Rules, moon: Planet, distanceAU: number): number | null {
  const star = findBody(world, moon.hostId);
  if (!star || !thawsInWarmth(moon.type)) return null;
  const facts = planetFacts({ ...moon, distance: distanceAU, moon: undefined }, star, rules);
  const t = planetTemp(facts, rules);
  return isTemperate(t, rules) ? thawChillK(t, rules.planets.snowK) : null;
}

/**
 * Empuja la luna fuera de su planeta, a `distanceAU` de la estrella: deja de ser luna (conserva su
 * id) y sigue lo de cualquier planeta empujado (otra órbita, choque con otro o fuera del sistema).
 */
export function freeMoon(
  world: World,
  rules: Rules,
  moon: Planet,
  distanceAU: number,
): MoonMoveOutcome {
  const hostPlanetId = moon.hostPlanetId;
  if (hostPlanetId === undefined || !moon.moon) return 'busy';
  if (inImpact(world, moon)) return 'busy';
  const chillK = thawsAt(world, rules, moon, distanceAU);
  const moonType = moon.type;
  const oldHost = findPlanet(world, hostPlanetId);
  world.moons = world.moons.filter((m) => m.id !== moon.id);
  delete moon.hostPlanetId;
  delete moon.moon;
  world.planets.push(moon);
  if (chillK !== null) moon.thaw = { until: world.year + thawYears(), chillK };
  rememberPlanet(moon, {
    year: world.year,
    kind: 'freed',
    ...(oldHost ? { from: planetName(oldHost) } : {}),
  });
  const star = findBody(world, moon.hostId);
  emit(world, {
    type: 'moon_freed',
    id: moon.id,
    name: planetName(moon),
    planetId: hostPlanetId,
    hostId: moon.hostId,
    moonType,
    thaw: chillK !== null,
    x: star?.x,
    y: star?.y,
  });
  const outcome = movePlanet(world, rules, moon, distanceAU);
  // Si no llegó a su órbita nueva (choque u otra estrella), no hay deshielo que esperar.
  if (outcome !== 'moved') delete moon.thaw;
  else if (star) reclassify(world, rules, moon, star, 'freed');
  return outcome;
}

/** Cada paso: las lunas heladas que cumplen su tiempo en la zona templada se deshielan. */
export function updateThaws(world: World, rules: Rules): void {
  for (const p of world.planets) {
    if (!p.thaw || world.year < p.thaw.until) continue;
    delete p.thaw;
    const star = findBody(world, p.hostId);
    rememberPlanet(p, { year: world.year, kind: 'thawed' });
    if (star) reclassify(world, rules, p, star, 'thaw');
    emit(world, {
      type: 'moon_thawed',
      id: p.id,
      name: planetName(p),
      hostId: p.hostId,
      planetType: p.type,
      x: star?.x,
      y: star?.y,
    });
  }
}

/** Años que le quedan de deshielo (null si no se está deshelando). */
export function thawLeftYears(world: World, p: Planet): number | null {
  return p.thaw ? Math.max(0, p.thaw.until - world.year) : null;
}
