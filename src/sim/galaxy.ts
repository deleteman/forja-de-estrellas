// Galaxias (fase 8): un agujero negro supermasivo atrae, hasta `supermassive.reachCells`, a todo lo
// que se mueve, con Newton suavizado en su núcleo (`coreCells`) y la masa de `gravityMass` (la de
// verdad, millones de soles, se ve en la ficha). Sin raíles: las órbitas salen de la gravedad.
// Lo que queda ligado (energía negativa respecto a él) no tiene rozamiento, así que gira para
// siempre; lo que pasa rápido sigue de largo y, con el rozamiento de siempre, puede frenarse lo
// bastante para quedar ligado (captura). La gravedad entre las estrellas de la galaxia (la de
// siempre, applyGravity) cambia sus órbitas al cruzarse: pueden abrirse, salir despedidas o caer
// al agujero. Al ligarse se emite `galaxy_joined`; al soltarse, `galaxy_left`.
import type { Rules } from '../rules/config';
import { gravityMass } from '../rules/physics';
import { displayName, type Body } from './bodies';
import { emit, type World } from './state';

/** Hasta dónde atrae entero (celdas): después se apaga poco a poco hasta `reachCells`. */
export function galaxyFullReach(rules: Rules): number {
  return rules.supermassive.reachCells * 0.9;
}

/** Factor k: la aceleración hacia el centro es (dx, dy) · k. 0 fuera de su alcance. */
export function centralPull(dx: number, dy: number, rules: Rules, mass = rules.supermassive.gravityMass) {
  const s = rules.supermassive;
  const r2 = dx * dx + dy * dy;
  if (r2 > s.reachCells * s.reachCells) return 0;
  const g = rules.physics.gravity * rules.laws.gravity;
  const s2 = r2 + s.coreCells * s.coreCells;
  // En el último décimo del alcance la atracción se apaga poco a poco (sin escalón).
  const r = Math.sqrt(r2);
  const edge = galaxyFullReach(rules);
  const fade = r > edge ? 1 - (r - edge) / (s.reachCells - edge) : 1;
  return ((g * mass) / (s2 * Math.sqrt(s2))) * fade;
}

/** Velocidad de una órbita circular a `r` celdas del centro (celdas por paso). */
export function circularSpeed(r: number, rules: Rules): number {
  return r * Math.sqrt(centralPull(r, 0, rules));
}

/** Energía por unidad de masa de `body` respecto a `center` (negativa = ligada). */
export function orbitEnergy(body: Body, center: Body, rules: Rules): number {
  const s = rules.supermassive;
  const dx = body.x - center.x;
  const dy = body.y - center.y;
  const r = Math.hypot(dx, dy);
  if (r > s.reachCells) return Infinity;
  const g = rules.physics.gravity * rules.laws.gravity;
  const v2 = (body.vx - center.vx) ** 2 + (body.vy - center.vy) ** 2;
  return v2 / 2 - (g * gravityMass(center, rules)) / Math.sqrt(r * r + s.coreCells * s.coreCells);
}

/** Los supermasivos del mundo. */
export function galaxyCenters(world: World): Body[] {
  return world.bodies.filter((b) => b.supermassive);
}

/** Cuántos cuerpos giran ligados a este supermasivo. */
export function galaxySize(world: World, center: Body): number {
  return world.bodies.reduce((n, b) => n + (b.boundTo === center.id ? 1 : 0), 0);
}

/**
 * Cada paso, tras la gravedad entre cuerpos: los supermasivos atraen a los cuerpos que se mueven
 * (y entre ellos, galaxias que se cruzan). Devuelve los que van ligados: esos no tienen rozamiento.
 */
export function applyGalaxies(world: World, moving: readonly Body[], rules: Rules): Set<Body> {
  const bound = new Set<Body>();
  const centers = galaxyCenters(world);
  if (centers.length === 0) {
    // Sin supermasivos (se borró o se lo tragó otro), nadie sigue ligado.
    for (const b of world.bodies) if (b.boundTo !== undefined) release(world, b);
    return bound;
  }
  for (const b of moving) {
    let best: Body | null = null;
    let bestE = 0;
    for (const c of centers) {
      if (c === b) continue;
      const dx = c.x - b.x;
      const dy = c.y - b.y;
      const k = centralPull(dx, dy, rules);
      if (k === 0) continue;
      b.vx += dx * k;
      b.vy += dy * k;
      // La reacción sobre el centro: la de la masa del cuerpo (casi nada).
      const back = centralPull(dx, dy, rules, gravityMass(b, rules));
      c.vx -= dx * back;
      c.vy -= dy * back;
      const e = orbitEnergy(b, c, rules);
      if (e < bestE) {
        bestE = e;
        best = c;
      }
    }
    if (b.supermassive) continue;
    if (best) {
      bound.add(b);
      if (b.boundTo !== best.id) join(world, b, best);
    } else if (b.boundTo !== undefined) {
      release(world, b);
    }
  }
  // Los que ya no existen como centro sueltan a los suyos.
  const ids = new Set(centers.map((c) => c.id));
  for (const b of world.bodies) {
    if (b.boundTo !== undefined && !ids.has(b.boundTo)) release(world, b);
  }
  return bound;
}

function join(world: World, b: Body, center: Body): void {
  b.boundTo = center.id;
  emit(world, {
    type: 'galaxy_joined',
    id: b.id,
    centerId: center.id,
    name: displayName(b),
    center: displayName(center),
    x: b.x,
    y: b.y,
  });
}

function release(world: World, b: Body): void {
  const from = b.boundTo;
  b.boundTo = undefined;
  emit(world, { type: 'galaxy_left', id: b.id, centerId: from, name: displayName(b), x: b.x, y: b.y });
}
