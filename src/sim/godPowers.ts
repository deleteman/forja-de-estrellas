// Lo que hacen en la simulación los poderes que cambian el universo de golpe. La parte de
// gestos está en src/input/powers; aquí solo las reglas, sin dibujar nada.
import type { Rules } from '../rules/config';
import { centralPull } from './galaxy';
import { groupForZ } from '../rules/elements';
import { gravityFactor } from '../rules/physics';
import { ignitionMass } from '../rules/stars';
import { displayName, type Body } from './bodies';
import { forceSupernova } from './fates/massive';
import { CARBON, CARBON_ELEMENTS, COMPOSITION_LENGTH, IRON, IRON_ELEMENTS } from '../rules/groups';
import { addGasAt, densityAt, forEachInCircle, takeFraction } from './gas';
import { markSeeds } from './seeds';
import { retype } from './star';
import { addStar, emit, findBody, type World } from './state';

export type IgniteResult = 'ok' | 'not_brown_dwarf' | 'no_gas';

/**
 * Encender a la fuerza: una enana marrón se convierte en enana roja tragando el doble del gas
 * que le falta (igniteCost) del gas de alrededor. Si no hay bastante gas, no pasa nada.
 */
export function forceIgnite(world: World, rules: Rules, star: Body): IgniteResult {
  if (star.phase !== 'brown_dwarf') return 'not_brown_dwarf';
  const deficit = Math.max(0, ignitionMass(rules) - star.mass);
  const need = (deficit * rules.powers.igniteCost) / rules.gas.gasToSolar;
  const radius = rules.gas.compressRadius * 2;
  let available = 0;
  forEachInCircle(world.gas, star.x, star.y, radius, (i) => (available += densityAt(world.gas, i)));
  if (available < need || available <= 0) return 'no_gas';
  const fraction = need / available;
  let taken = 0;
  forEachInCircle(world.gas, star.x, star.y, radius, (i) => {
    taken += takeFraction(world.gas, i, fraction, star.composition);
  });
  const fromMass = star.mass;
  star.mass += taken * rules.gas.gasToSolar;
  retype(star, rules);
  emit(world, {
    type: 'star_grew',
    id: star.id,
    mass: star.mass,
    starType: star.type,
    fromMass,
    fromType: 'brown_dwarf',
    forced: true,
    x: star.x,
    y: star.y,
  });
  return 'ok';
}

/** Provocar supernova: devuelve false si la estrella no es masiva o ya está muerta. */
export function provokeSupernova(world: World, rules: Rules, star: Body): boolean {
  return forceSupernova(star, { world, rules, years: 0, seconds: 0 });
}

/** Suelta un agujero negro de blackHoleMass soles donde se toque. */
export function placeBlackHole(world: World, rules: Rules, x: number, y: number): Body {
  const bh = addStar(world, { mass: rules.powers.blackHoleMass, x, y, phase: 'black_hole' }, rules);
  emit(world, { type: 'black_hole_placed', id: bh.id, mass: bh.mass, x, y });
  return bh;
}

/**
 * Suelta un agujero negro supermasivo (`supermassive.mass` soles de verdad) donde se toque: el
 * centro de una galaxia (sim/galaxy.ts).
 */
export function placeSupermassive(world: World, rules: Rules, x: number, y: number): Body {
  const spec = { mass: rules.supermassive.mass, x, y, phase: 'black_hole' as const };
  const bh = addStar(world, { ...spec, supermassive: true }, rules);
  emit(world, {
    type: 'black_hole_placed',
    id: bh.id,
    mass: bh.mass,
    supermassive: true,
    name: displayName(bh),
    x,
    y,
  });
  return bh;
}

/** Atraer: marca una pareja para que se junte hasta chocar. */
export function attract(world: World, a: Body, b: Body): boolean {
  if (a.id === b.id || !findBody(world, a.id) || !findBody(world, b.id)) return false;
  const exists = world.attractions.some(
    ([x, y]) => (x === a.id && y === b.id) || (x === b.id && y === a.id),
  );
  if (!exists) world.attractions.push([a.id, b.id]);
  emit(world, { type: 'attract', ids: [a.id, b.id], names: [displayName(a), displayName(b)] });
  return true;
}

/**
 * Sembrar elemento: añade al gas el grupo de un elemento que ya existe en este universo.
 * Devuelve la densidad añadida (0 si el elemento aún no se ha forjado).
 */
export function seedElement(
  world: World,
  rules: Rules,
  z: number,
  x: number,
  y: number,
  radius: number,
  dtSec: number,
): number {
  if (!world.discovered[z]) return 0;
  const fractions = new Array<number>(COMPOSITION_LENGTH).fill(0);
  fractions[groupForZ(z)] = 1;
  // El carbono y el hierro llevan su marca: así dan planetas de carbono y de hierro.
  if (CARBON_ELEMENTS.includes(z)) fractions[CARBON] = 1;
  if (IRON_ELEMENTS.includes(z)) fractions[IRON] = 1;
  markSeeds(world, [z], x, y, radius);
  let added = 0;
  forEachInCircle(world.gas, x, y, radius, (i, w) => {
    added += addGasAt(
      world.gas,
      i,
      rules.powers.seedRate * w * dtSec,
      fractions,
      rules.gas.maxDensity,
    );
  });
  return added;
}

/**
 * Poner en órbita: `body` pasa a girar alrededor de `center` con la velocidad de una órbita
 * circular para la gravedad del juego (con su suavizado). Devuelve false si son el mismo cuerpo.
 */
export function setCircularOrbit(world: World, rules: Rules, body: Body, center: Body): boolean {
  if (body.id === center.id) return false;
  const dx = body.x - center.x;
  const dy = body.y - center.y;
  const r = Math.hypot(dx, dy);
  if (r <= 0) return false;
  // Aceleración hacia el centro = G·M·r / (r² + ε²)^1,5 × alcance = v² / r. Un supermasivo
  // atrae con su propia regla (sim/galaxy.ts).
  const heavier = Math.max(body.mass, center.mass);
  const accel = center.supermassive
    ? centralPull(dx, dy, rules) * r
    : gravityFactor(dx, dy, rules, heavier) * center.mass * r;
  // Fuera del alcance de su gravedad no hay órbita posible.
  if (accel <= 0) return false;
  const v = Math.min(Math.sqrt(accel * r), rules.physics.maxSpeed);
  body.vx = center.vx - (dy / r) * v;
  body.vy = center.vy + (dx / r) * v;
  emit(world, {
    type: 'orbit_set',
    id: body.id,
    center: center.id,
    names: [displayName(body), displayName(center)],
    x: body.x,
    y: body.y,
  });
  return true;
}

/**
 * Velocidad (celdas/paso) que gana un cuerpo al empujarlo con un arrastre de (dx, dy) celdas: los
 * pesados cuestan más de mover (poder Empujar y la galáctica que aparta su estrella).
 */
export function pushImpulse(body: Body, dx: number, dy: number, rules: Rules): [number, number] {
  const k = rules.powers.pushStrength / Math.sqrt(Math.max(body.mass, 0.01));
  return [dx * k, dy * k];
}
