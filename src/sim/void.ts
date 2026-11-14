// El vacío del universo infinito (fase 8). Sin bordes, algo lanzado lejos se iría para siempre:
// cada `map.void.checkSteps` pasos, un cuerpo suelto (fuera de un sistema) sin otro cuerpo, sin gas
// y fuera de lo que se ve a `map.void.lostCells` celdas se pierde en el vacío (`body_lost`, en el
// diario: tocarlo lleva hasta él). Deja de moverse y de atraer (activeBodies lo salta), pero sigue
// envejeciendo con sus planetas. En cuanto algo se le acerca o se mira, vuelve a simularse. Un
// planeta errante sin nadie a esa distancia se pierde del todo (`rogue_lost`).
import type { Rules } from '../rules/config';
import { displayName, type Body } from './bodies';
import type { Watch } from './chunkSleep';
import type { GasGrid } from './chunks';
import { planetName } from './planets';
import { emit, type World } from './state';

/** Pasos desde la última mirada (no se guarda: tras cargar, se mira antes, sin más). */
const clocks = new WeakMap<World, number>();

/** Distancia de un punto a un recuadro (0 dentro). */
function toBox(x: number, y: number, x0: number, y0: number, x1: number, y1: number): number {
  const dx = Math.max(x0 - x, 0, x - x1);
  const dy = Math.max(y0 - y, 0, y - y1);
  return Math.hypot(dx, dy);
}

function gasNear(gas: GasGrid, x: number, y: number, reach: number): boolean {
  const s = gas.size;
  for (const c of gas.chunks.values()) {
    if (toBox(x, y, c.x0, c.y0, c.x0 + s, c.y0 + s) <= reach) return true;
  }
  return false;
}

function bodyNear(world: World, b: Body, reach: number): boolean {
  for (const o of world.bodies) {
    if (o !== b && Math.hypot(o.x - b.x, o.y - b.y) <= reach) return true;
  }
  return false;
}

function seen(watch: Watch | undefined, x: number, y: number): boolean {
  return !!watch && toBox(x, y, watch.x0, watch.y0, watch.x1, watch.y1) === 0;
}

/** ¿Está este punto lejos de todo? (ni cuerpos salvo `self`, ni gas, ni la vista). */
export function farFromAll(world: World, x: number, y: number, reach: number, self?: Body): boolean {
  if (seen(world.watch, x, y)) return false;
  if (gasNear(world.gas, x, y, reach)) return false;
  for (const o of world.bodies) {
    if (o !== self && Math.hypot(o.x - x, o.y - y) <= reach) return false;
  }
  return true;
}

/** Cada paso (solo hace algo en el infinito y cada checkSteps pasos). */
export function updateVoid(world: World, rules: Rules): void {
  if (!world.gas.infinite) return;
  const { checkSteps, lostCells } = rules.map.void;
  const clock = (clocks.get(world) ?? 0) + 1;
  if (clock < checkSteps) {
    clocks.set(world, clock);
    return;
  }
  clocks.set(world, 0);
  for (const b of world.bodies) {
    if (b.adrift) {
      // Algo se le ha acercado o se mira: vuelve.
      if (!farFromAll(world, b.x, b.y, lostCells, b)) b.adrift = undefined;
      continue;
    }
    if (b.systemId !== undefined) continue;
    if (bodyNear(world, b, lostCells) || !farFromAll(world, b.x, b.y, lostCells, b)) continue;
    b.adrift = true;
    b.vx = 0;
    b.vy = 0;
    emit(world, { type: 'body_lost', id: b.id, name: displayName(b), x: b.x, y: b.y });
  }
  world.rogues = world.rogues.filter((r) => {
    if (!farFromAll(world, r.x, r.y, lostCells)) return true;
    emit(world, {
      type: 'rogue_lost',
      id: r.planet.id,
      name: planetName(r.planet),
      x: r.x,
      y: r.y,
    });
    return false;
  });
}
