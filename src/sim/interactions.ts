// Interacciones entre cuerpos en cada paso: choques, desgarros junto a agujeros negros,
// estrellas caníbales y el tirón del poder Atraer.
import type { Rules } from '../rules/config';
import { currentRadius, displayName, isAliveStar, isLiving, type Body } from './bodies';
import { resolveCollision, tidalDisruption, tidalRange, type Resolution } from './collisions';
import { eject } from './ejecta';
import { leaveSystem } from './multiples';
import { retype } from './star';
import { mergeSeeds } from './seeds';
import { nearPairs } from './spatialGrid';
import { sameSystem } from './starSystems';
import { emit, findBody, removeBody, type World } from './state';

/** Aplica el resultado de un choque al mundo. */
export function applyResolution(world: World, rules: Rules, a: Body, b: Body, r: Resolution): void {
  announceSwallowedSystems(world, a, b, r);
  // Lo sembrado que llevaban pasa a lo que queda del choque (estrella o gas).
  const seeded = mergeSeeds(a.seeded, b.seeded);
  if (seeded.length > 0) {
    for (const s of r.survivors) s.seeded = mergeSeeds(s.seeded, seeded);
    for (const e of r.ejecta) e.seeded = mergeSeeds(e.seeded, seeded);
  }
  removeBody(world, a.id);
  removeBody(world, b.id);
  for (const s of r.survivors) world.bodies.push(s);
  for (const e of r.events) emit(world, e);
  for (const e of r.ejecta) eject(world, rules, e);
}

/** Si un agujero negro se traga una estrella con planetas, se va el sistema entero. */
function announceSwallowedSystems(world: World, a: Body, b: Body, r: Resolution): void {
  const hole = a.phase === 'black_hole' ? a : b.phase === 'black_hole' ? b : null;
  if (!hole) return;
  const victim = hole === a ? b : a;
  if (r.survivors.some((s) => s.id === victim.id)) return;
  const planets = world.planets.filter((p) => p.hostId === victim.id).length;
  if (planets === 0) return;
  emit(world, {
    type: 'system_swallowed',
    id: victim.id,
    holeId: hole.id,
    planets,
    name: displayName(victim),
    x: victim.x,
    y: victim.y,
  });
}

/** Busca parejas que se tocan (o estrellas al alcance de un agujero negro) y las resuelve. */
export function handleCollisions(world: World, rules: Rules): void {
  const minR = rules.collisions.minRadiusCells;
  let found = true;
  // Cada choque cambia la lista, así que se repite hasta que no quede ninguno (con tope).
  for (let guard = 0; found && guard < 20; guard++) {
    found = false;
    const bodies = world.bodies;
    // Radio de choque de cada uno y hasta dónde puede tocar (con el desgarro de un agujero).
    const radius = bodies.map((b) => Math.max(minR, currentRadius(b, rules)));
    const reach = bodies.map(
      (b, i) => 2 * (radius[i]! + (b.phase === 'black_hole' ? tidalRange(b, rules) : 0)),
    );
    const partners = nearPairs(bodies, reach);
    outer: for (let i = 0; i < bodies.length; i++) {
      const a = bodies[i]!;
      for (const j of partners[i]!) {
        const b = bodies[j]!;
        // Las de un mismo sistema no chocan: se acercan en espiral (multipleInteractions.ts).
        if (sameSystem(a, b)) continue;
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        const touch = radius[i]! + radius[j]!;
        const bh = a.phase === 'black_hole' ? a : b.phase === 'black_hole' ? b : null;
        const other = bh === a ? b : a;
        if (bh && isLiving(other) && d < touch + tidalRange(bh, rules)) {
          applyResolution(world, rules, a, b, tidalDisruption(other, bh));
          found = true;
          break outer;
        }
        if (d < touch) {
          applyResolution(world, rules, a, b, resolveCollision(a, b, rules));
          found = true;
          break outer;
        }
      }
    }
  }
}

/**
 * Margen del alcance de los caníbales al buscar parejas: las masas cambian durante la pasada y
 * con ellas los radios (muy poco en un paso).
 */
const CANNIBAL_SLACK = 1.5;

/** La estrella grande le roba gas poco a poco a una compañera pequeña muy cercana. */
export function handleCannibals(world: World, rules: Rules, years: number): void {
  const c = rules.collisions.cannibal;
  const stars = world.bodies.filter(isAliveStar);
  const reach = stars.map((s) => 2 * CANNIBAL_SLACK * c.rangeFactor * currentRadius(s, rules));
  const partners = nearPairs(stars, reach);
  for (let i = 0; i < stars.length; i++) {
    for (const j of partners[i]!) {
      const [big, small] =
        stars[i]!.mass >= stars[j]!.mass ? [stars[i]!, stars[j]!] : [stars[j]!, stars[i]!];
      if (big.mass < small.mass * c.massRatio) continue;
      // En un sistema múltiple el gas pasa con sus propias reglas (paso de gas).
      if (sameSystem(big, small)) continue;
      const range = c.rangeFactor * (currentRadius(big, rules) + currentRadius(small, rules));
      if (Math.hypot(big.x - small.x, big.y - small.y) > range) continue;
      const stolen = Math.min(small.mass * 0.5, c.ratePerMy * (years / 1e6));
      if (stolen <= 0) continue;
      small.mass -= stolen;
      big.mass += stolen;
      retype(small, rules);
      retype(big, rules);
      const key = `${big.id}-${small.id}`;
      if (!world.cannibals.includes(key)) {
        world.cannibals.push(key);
        emit(world, {
          type: 'cannibal',
          id: big.id,
          victim: small.id,
          names: [displayName(big), displayName(small)],
          x: big.x,
          y: big.y,
        });
      }
    }
  }
}

/** Atraer: las parejas marcadas se aceleran la una hacia la otra hasta chocar. */
export function applyAttractions(world: World, rules: Rules): void {
  const k = rules.powers.attractStrength;
  world.attractions = world.attractions.filter(([ia, ib]) => {
    const a = findBody(world, ia);
    const b = findBody(world, ib);
    if (!a || !b) return false;
    // Atraer suelta a las dos de sus sistemas para que puedan chocar de verdad.
    if (a.systemId !== undefined) leaveSystem(world, rules, a);
    if (b.systemId !== undefined) leaveSystem(world, rules, b);
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const d = Math.hypot(dx, dy) || 1;
    a.vx += (dx / d) * k;
    a.vy += (dy / d) * k;
    b.vx -= (dx / d) * k;
    b.vy -= (dy / d) * k;
    return true;
  });
}
