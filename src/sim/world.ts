// El paso de simulación y operaciones de alto nivel sobre el mundo. Nada de aquí dibuja ni
// toca el DOM. El estado y sus operaciones básicas están en state.ts.
import type { Rules } from '../rules/config';
import { updateAccretion } from './accretion';
import { activeBodies } from './activeBodies';
import { updateChaos } from './chaos';
import { updateChunkSleep } from './chunkSleep';
import { applyGalaxies } from './galaxy';
import { diffuse, totalGas } from './gas';
import { applyGravity, driftGas, moveBodies } from './gravity';
import { applyAttractions, handleCannibals, handleCollisions } from './interactions';
import { updateLate } from './lateElements';
import { updateLife } from './life';
import { updateMultiples } from './multipleInteractions';
import { updateMoons } from './moons';
import { updateThaws } from './moonPowers';
import { updateDisks, updatePlanets } from './planets';
import { updateRogues } from './rogues';
import { updateStars } from './starUpdate';
import { emit, findBody, type World } from './state';
import { moveSystems } from './starSystems';
import { updateVoid } from './void';

export {
  addStar,
  createWorld,
  drainEvents,
  elementCount,
  emit,
  findBody,
  removeBody,
  type Discovery,
  type LateEvent,
  type World,
} from './state';

/** Pone nombre a un cuerpo y lo apunta en el diario. */
export function nameBody(world: World, id: number, name: string): boolean {
  const body = findBody(world, id);
  const clean = name.trim().slice(0, 24);
  if (!body || !clean || clean === body.name) return false;
  body.name = clean;
  emit(world, { type: `${body.kind}_named`, id, name: clean, x: body.x, y: body.y });
  return true;
}

/** Masa total del mundo en soles: gas más cuerpos. */
export function totalMass(world: World, rules: Rules): number {
  let m = totalGas(world.gas) * rules.gas.gasToSolar;
  for (const b of world.bodies) m += b.mass;
  return m;
}

/**
 * Avanza la simulación un paso. Los cuerpos y el gas se mueven un paso; las edades y el año
 * avanzan `years` (rules.sim.stepYears normalmente, más si el tiempo va muy rápido).
 * `seconds` es el tiempo real que cubre el paso: lo usan las fases que duran segundos de
 * verdad (el parpadeo de hierro y la nebulosa), para que se vean a cualquier velocidad.
 */
export function step(
  world: World,
  rules: Rules,
  years = rules.sim.stepYears,
  seconds = 1 / rules.sim.stepsPerSecond,
): void {
  world.year += years;
  updateStars(world, rules, years, seconds);

  // Por encima de chunks.maxActiveBodies, los lejos de lo que se ve se quedan quietos.
  const moving = activeBodies(world, rules);
  applyGravity(moving, rules);
  // Los supermasivos atraen de lejos; lo ligado a ellos gira sin rozamiento (sim/galaxy.ts).
  const bound = applyGalaxies(world, moving, rules);
  applyAttractions(world, rules);
  moveBodies(moving, rules, world.gas, bound);
  // Las estrellas de un sistema múltiple vuelven a sus raíles alrededor de su centro.
  moveSystems(world, rules, seconds);
  handleCollisions(world, rules);
  updateRogues(world, rules);
  handleCannibals(world, rules, years);
  updateMultiples(world, rules, years);

  // Los choques pueden haber cambiado la lista: se vuelve a elegir.
  const active = activeBodies(world, rules);
  updateChunkSleep(world.gas, active, world.watch, rules);
  driftGas(world.gas, active, rules);
  updateAccretion(world, rules, active);
  diffuse(world.gas, rules.gas.diffusion);

  updateDisks(world, rules, seconds);
  updatePlanets(world, rules);
  updateMoons(world, rules);
  updateThaws(world, rules);
  updateLate(world, rules);
  updateLife(world, rules, years);
  updateChaos(world, rules, years);
  updateVoid(world, rules);
}
