// Los dobles bucles de todos contra todos de antes de la fase 8 (gravedad, choques y caníbales),
// copiados tal cual, para comprobar que la rejilla espacial da lo mismo.
import type { Rules } from '../../src/rules/config';
import { gravityFactor } from '../../src/rules/physics';
import { currentRadius, isAliveStar, isLiving, type Body } from '../../src/sim/bodies';
import { resolveCollision, tidalDisruption, tidalRange } from '../../src/sim/collisions';
import { applyResolution } from '../../src/sim/interactions';
import { retype } from '../../src/sim/star';
import { sameSystem } from '../../src/sim/starSystems';
import type { World } from '../../src/sim/state';

export function legacyGravity(bodies: Body[], rules: Rules): void {
  for (let i = 0; i < bodies.length; i++) {
    const a = bodies[i]!;
    for (let j = i + 1; j < bodies.length; j++) {
      const b = bodies[j]!;
      if (a.systemId !== undefined && a.systemId === b.systemId) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const inv = gravityFactor(dx, dy, rules, Math.max(a.mass, b.mass));
      if (inv === 0) continue;
      a.vx += dx * inv * b.mass;
      a.vy += dy * inv * b.mass;
      b.vx -= dx * inv * a.mass;
      b.vy -= dy * inv * a.mass;
    }
  }
}

export function legacyCollisions(world: World, rules: Rules): void {
  const minR = rules.collisions.minRadiusCells;
  let found = true;
  for (let guard = 0; found && guard < 20; guard++) {
    found = false;
    const bodies = world.bodies;
    outer: for (let i = 0; i < bodies.length; i++) {
      const a = bodies[i]!;
      for (let j = i + 1; j < bodies.length; j++) {
        const b = bodies[j]!;
        if (sameSystem(a, b)) continue;
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        const touch =
          Math.max(minR, currentRadius(a, rules)) + Math.max(minR, currentRadius(b, rules));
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

/** Solo el robo de masa (sin el evento): basta para comparar masas. */
export function legacyCannibals(world: World, rules: Rules, years: number): void {
  const c = rules.collisions.cannibal;
  const stars = world.bodies.filter(isAliveStar);
  for (let i = 0; i < stars.length; i++) {
    for (let j = i + 1; j < stars.length; j++) {
      const [big, small] =
        stars[i]!.mass >= stars[j]!.mass ? [stars[i]!, stars[j]!] : [stars[j]!, stars[i]!];
      if (big.mass < small.mass * c.massRatio) continue;
      if (sameSystem(big, small)) continue;
      const range = c.rangeFactor * (currentRadius(big, rules) + currentRadius(small, rules));
      if (Math.hypot(big.x - small.x, big.y - small.y) > range) continue;
      const stolen = Math.min(small.mass * 0.5, c.ratePerMy * (years / 1e6));
      if (stolen <= 0) continue;
      small.mass -= stolen;
      big.mass += stolen;
      retype(small, rules);
      retype(big, rules);
    }
  }
}
