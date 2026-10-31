// Estado del mundo y el paso de simulación. Nada de aquí dibuja ni toca el DOM.
import type { Rules } from '../rules/config';
import { createStar, type Body, type StarSpec } from './bodies';
import { JOURNAL_LIMIT, type SimEvent } from './events';
import { createGas, diffuse, totalGas, type GasGrid } from './gas';
import { applyGravity, driftGas, moveBodies } from './gravity';
import type { RngState } from './rng';

export interface World {
  /** Año del universo. */
  year: number;
  gas: GasGrid;
  bodies: Body[];
  nextId: number;
  /** Últimos eventos (recortado a JOURNAL_LIMIT). */
  journal: SimEvent[];
  /** Eventos todavía no repartidos al resto del juego. */
  pending: SimEvent[];
  rng: RngState;
}

export function createWorld(rules: Rules, seed = 1): World {
  return {
    year: 0,
    gas: createGas(rules.map.cols, rules.map.rows),
    bodies: [],
    nextId: 1,
    journal: [],
    pending: [],
    rng: { seed },
  };
}

/** Añade un evento al diario y a la cola de pendientes. */
export function emit(world: World, event: Omit<SimEvent, 'year'> & { year?: number }): SimEvent {
  const e: SimEvent = { ...event, year: event.year ?? world.year } as SimEvent;
  world.journal.push(e);
  if (world.journal.length > JOURNAL_LIMIT) {
    world.journal.splice(0, world.journal.length - JOURNAL_LIMIT);
  }
  world.pending.push(e);
  return e;
}

/** Saca los eventos pendientes (para publicarlos en el bus). */
export function drainEvents(world: World): SimEvent[] {
  const out = world.pending;
  world.pending = [];
  return out;
}

/** Crea una estrella con un id nuevo y la añade al mundo (sin emitir eventos). */
export function addStar(world: World, spec: StarSpec, rules: Rules): Body {
  const star = createStar(world.nextId++, spec, rules);
  world.bodies.push(star);
  return star;
}

export function findBody(world: World, id: number): Body | undefined {
  return world.bodies.find((b) => b.id === id);
}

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
 */
export function step(world: World, rules: Rules, years = rules.sim.stepYears): void {
  world.year += years;
  for (const b of world.bodies) b.age += years;

  applyGravity(world.bodies, rules);
  moveBodies(world.bodies, rules, world.gas.cols, world.gas.rows);

  driftGas(world.gas, world.bodies, rules);
  diffuse(world.gas, rules.gas.diffusion);
}
