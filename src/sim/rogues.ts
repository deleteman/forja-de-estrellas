// Planetas errantes (extra de la fase 4): los expulsados de su sistema cruzan el mapa en línea
// recta. Una estrella viva que pasa a captureCells o menos lo captura y lo pone en una órbita libre
// (`planet_captured`); un agujero negro se lo traga; si sale del mapa, se pierde (`rogue_lost`).
// La gravedad no los desvía: es una simplificación para que se puedan seguir con la vista.
import type { Rules } from '../rules/config';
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
import { emit, type World } from './state';

/** La órbita libre más separada de las que ya tiene la estrella (en escala logarítmica). */
export function freeOrbit(slots: number[], taken: number[]): number {
  let best = slots[slots.length - 1]!;
  let bestGap = -1;
  for (const d of slots) {
    const gap =
      taken.length === 0 ? Infinity : Math.min(...taken.map((t) => Math.abs(Math.log(d / t))));
    if (gap > bestGap) {
      best = d;
      bestGap = gap;
    }
  }
  return best;
}

/** Una estrella captura al errante: entra en su sistema en una órbita libre. */
function capture(world: World, rules: Rules, r: Rogue, star: Body): void {
  const p: Planet = r.planet;
  const L = luminosityForMass(star.mass, rules);
  p.hostId = star.id;
  p.baseLuminosity = L;
  p.distance = freeOrbit(
    orbitSlots(L, rules),
    planetsOf(world, star.id).map((q) => q.distance),
  );
  p.angle = nextRandom(world.rng) * Math.PI * 2;
  p.hostPhase = star.phase;
  world.planets.push(p);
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
    for (const b of world.bodies) {
      if (b.id === r.fromId || Math.hypot(b.x - r.x, b.y - r.y) > captureCells) continue;
      if (b.phase === 'black_hole') {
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
          x: b.x,
          y: b.y,
        });
        return false;
      }
      if (isAliveStar(b)) {
        capture(world, rules, r, b);
        return false;
      }
    }
    return true;
  });
}
