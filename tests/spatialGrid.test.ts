// Rejilla espacial (fase 8, src/sim/spatialGrid.ts): da las mismas parejas que todos contra todos,
// y la gravedad, los choques y los caníbales dan lo mismo que con el doble bucle de antes.
import { describe, expect, it } from 'vitest';
import { rules } from '../src/rules/config';
import { createGas } from '../src/sim/chunks';
import type { Phase } from '../src/sim/bodies';
import { applyGravity } from '../src/sim/gravity';
import { handleCannibals, handleCollisions } from '../src/sim/interactions';
import { nearPairs } from '../src/sim/spatialGrid';
import { addStar, createWorld, type World } from '../src/sim/world';
import { legacyCannibals, legacyCollisions, legacyGravity } from './helpers/legacyPairs';

function rnd(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    return s / 0x7fffffff;
  };
}

/** Muchos cuerpos de todo tipo en un mapa grande, con grupos apretados para que haya choques. */
function crowd(n: number, seed = 3): World {
  const w = createWorld(rules, seed);
  w.gas = createGas(512, 384);
  const r = rnd(seed);
  const phases: Phase[] = ['main_sequence', 'main_sequence', 'red_giant', 'neutron_star', 'black_hole'];
  for (let k = 0; k < n; k++) {
    // La mitad en 10 grupos pequeños; el resto repartido.
    const group = k % 2 === 0;
    const gx = 40 + (k % 10) * 45;
    const gy = 40 + ((k * 7) % 7) * 45;
    addStar(
      w,
      {
        mass: 0.2 + r() * (k % 9 === 0 ? 40 : 4),
        x: group ? gx + r() * 4 : r() * 512,
        y: group ? gy + r() * 4 : r() * 384,
        vx: (r() - 0.5) * 0.05,
        vy: (r() - 0.5) * 0.05,
        phase: phases[k % phases.length],
      },
      rules,
    );
  }
  return w;
}

describe('parejas cercanas', () => {
  it('las mismas parejas que la cuenta a mano, en orden y sin repetir', () => {
    const r = rnd(9);
    const pts = Array.from({ length: 300 }, () => ({ x: r() * 400, y: r() * 300 }));
    const reach = pts.map(() => 2 + r() * (r() < 0.1 ? 60 : 10));
    const got = nearPairs(pts, reach);
    for (let i = 0; i < pts.length; i++) {
      const want: number[] = [];
      for (let j = i + 1; j < pts.length; j++) {
        const d = Math.hypot(pts[i]!.x - pts[j]!.x, pts[i]!.y - pts[j]!.y);
        if (d <= Math.max(reach[i]!, reach[j]!)) want.push(j);
      }
      expect(got[i], `cuerpo ${i}`).toEqual(want);
    }
  });

  it('con pocos cuerpos van todas las parejas (el doble bucle de siempre)', () => {
    const got = nearPairs(
      [
        { x: 0, y: 0 },
        { x: 100, y: 0 },
        { x: 200, y: 0 },
      ],
      [1, 1, 1],
    );
    expect(got).toEqual([[1, 2], [2], []]);
  });
});

describe('igual que todos contra todos', () => {
  it('la gravedad da lo mismo bit a bit', () => {
    const a = crowd(300);
    const b = structuredClone(a);
    applyGravity(a.bodies, rules);
    legacyGravity(b.bodies, rules);
    expect(a.bodies.map((x) => [x.vx, x.vy])).toEqual(b.bodies.map((x) => [x.vx, x.vy]));
    expect(a.bodies.some((x, i) => x.vx !== crowd(300).bodies[i]!.vx)).toBe(true);
  });

  it('los choques se resuelven igual y en el mismo orden', () => {
    const a = crowd(200);
    const b = structuredClone(a);
    handleCollisions(a, rules);
    legacyCollisions(b, rules);
    const look = (w: World) => w.bodies.map((x) => [x.id, x.phase, x.mass, x.x, x.y]);
    expect(look(a)).toEqual(look(b));
    expect(a.journal.map((e) => [e.type, e.seq])).toEqual(b.journal.map((e) => [e.type, e.seq]));
    expect(a.bodies.length).toBeLessThan(200);
  });

  it('los caníbales roban lo mismo', () => {
    const a = crowd(200);
    // Parejas apretadas de grande y pequeña.
    for (let k = 0; k < 30; k++) {
      addStar(a, { mass: 6, x: 20 + k * 15, y: 350 }, rules);
      addStar(a, { mass: 0.5, x: 20.6 + k * 15, y: 350.4 }, rules);
    }
    const b = structuredClone(a);
    handleCannibals(a, rules, 1e5);
    legacyCannibals(b, rules, 1e5);
    expect(a.bodies.map((x) => x.mass)).toEqual(b.bodies.map((x) => x.mass));
    expect(a.journal.some((e) => e.type === 'cannibal')).toBe(true);
  });
});
