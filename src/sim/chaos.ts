// Modo caos (interruptor de las leyes): cada `chaos.everyMy` millones de años pasa algo al azar.
// Cada evento es una estrategia de CHAOS_EVENTS con su entrada en rules.json `chaos.events`
// (peso y números); añadir uno es añadir una entrada aquí y otra allí.
import type { ChaosEventRules, Rules } from '../rules/config';
import { launchBolide } from './bolides';
import { nextRandom, randomRange } from './rng';
import { addStar, emit, type World } from './state';

export interface ChaosEvent {
  /** Lo hace y devuelve true; false si ahora no puede pasar (p. ej. no hay planetas). */
  run(world: World, rules: Rules, def: ChaosEventRules): boolean;
}

/** Punto al azar del borde del mapa y velocidad hacia un punto al azar de dentro. */
export function entryFromEdge(
  world: World,
  speed: number,
): { x: number; y: number; vx: number; vy: number } {
  // En el infinito entra por el borde de lo que se ve (o de la zona del principio).
  const w = world.gas.infinite ? world.watch : undefined;
  const ox = w ? w.x0 : 0;
  const oy = w ? w.y0 : 0;
  const cols = w ? w.x1 - w.x0 : world.gas.cols;
  const rows = w ? w.y1 - w.y0 : world.gas.rows;
  const side = Math.floor(nextRandom(world.rng) * 4);
  const t = nextRandom(world.rng);
  const x = ox + (side === 0 ? 0 : side === 1 ? cols : t * cols);
  const y = oy + (side === 2 ? 0 : side === 3 ? rows : t * rows);
  // Hacia el tercio central, para que cruce el mapa y no se quede en la esquina.
  const tx = ox + randomRange(world.rng, cols / 3, (2 * cols) / 3);
  const ty = oy + randomRange(world.rng, rows / 3, (2 * rows) / 3);
  const d = Math.hypot(tx - x, ty - y) || 1;
  return { x, y, vx: ((tx - x) / d) * speed, vy: ((ty - y) / d) * speed };
}

/** Algo que entra por el borde: una estrella errante o un agujero negro vagabundo. */
function intruder(kind: string, phase?: 'black_hole'): ChaosEvent {
  return {
    run(world, rules, def) {
      const [lo = 1, hi = lo] = def.mass ?? [];
      const mass = randomRange(world.rng, lo, hi);
      const entry = entryFromEdge(world, def.speed ?? 0.05);
      const body = addStar(world, { mass, ...entry, ...(phase ? { phase } : {}) }, rules);
      emit(world, { type: 'chaos_event', kind, id: body.id, mass, x: body.x, y: body.y });
      return true;
    },
  };
}

export const CHAOS_EVENTS: Record<string, ChaosEvent> = {
  rogue_star: intruder('rogue_star'),
  wandering_black_hole: intruder('wandering_black_hole', 'black_hole'),
  // Un cometa gigante se rompe en varios que caen sobre el mismo planeta.
  giant_comet: {
    run(world, _rules, def) {
      if (world.planets.length === 0) return false;
      const planet = world.planets[Math.floor(nextRandom(world.rng) * world.planets.length)]!;
      const host = world.bodies.find((b) => b.id === planet.hostId);
      const comets = Math.max(1, def.comets ?? 1);
      for (let i = 0; i < comets; i++) launchBolide(world, planet, 'comet');
      emit(world, {
        type: 'chaos_event',
        kind: 'giant_comet',
        planetId: planet.id,
        hostId: planet.hostId,
        x: host?.x,
        y: host?.y,
      });
      return true;
    },
  },
};

/** Elige un evento por peso entre los que están en la tabla y en rules.json. */
export function pickChaosEvent(
  rules: Rules,
  r: number,
  skip: readonly string[] = [],
): string | null {
  const ids = Object.keys(rules.chaos.events).filter(
    (id) => CHAOS_EVENTS[id] && !skip.includes(id),
  );
  const total = ids.reduce((s, id) => s + Math.max(0, rules.chaos.events[id]!.weight), 0);
  if (total <= 0) return null;
  let acc = r * total;
  for (const id of ids) {
    acc -= Math.max(0, rules.chaos.events[id]!.weight);
    if (acc < 0) return id;
  }
  return ids.at(-1) ?? null;
}

/** Cuenta los años y, con el modo caos encendido, suelta un evento cada `everyMy`. */
export function updateChaos(world: World, rules: Rules, years: number): void {
  if (!rules.laws.chaos) return;
  world.chaosYears += years;
  const every = rules.chaos.everyMy * 1e6;
  if (world.chaosYears < every) return;
  world.chaosYears -= every;
  // Si el elegido no puede pasar ahora, se prueba otro.
  const tried: string[] = [];
  for (;;) {
    const id = pickChaosEvent(rules, nextRandom(world.rng), tried);
    if (!id) return;
    if (CHAOS_EVENTS[id]!.run(world, rules, rules.chaos.events[id]!)) return;
    tried.push(id);
  }
}
