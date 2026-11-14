// Cuerpos activos (fase 8, src/sim/activeBodies.ts): por encima de chunks.maxActiveBodies, los
// lejos de lo que se ve se quedan quietos pero siguen envejeciendo.
import { describe, expect, it } from 'vitest';
import { rules } from '../src/rules/config';
import { createGas } from '../src/sim/chunks';
import { activeBodies } from '../src/sim/activeBodies';
import { addStar, createWorld, step, type World } from '../src/sim/world';

const r = { ...rules, chunks: { ...rules.chunks, maxActiveBodies: 5 } };

/** Diez estrellas en fila, de izquierda a derecha, cada una con su velocidad. */
function row(): World {
  const w = createWorld(rules, 1);
  w.gas = createGas(512, 384);
  for (let k = 0; k < 10; k++) addStar(w, { mass: 1, x: 10 + k * 40, y: 50, vx: 0.05 }, rules);
  return w;
}

describe('cuerpos activos', () => {
  it('con pocos cuerpos o sin nadie mirando, todos (la misma lista)', () => {
    const w = row();
    expect(activeBodies(w, rules)).toBe(w.bodies);
    expect(activeBodies(w, r)).toBe(w.bodies); // sin watch
  });

  it('por encima del tope, los más cercanos a lo que se ve, en el orden del mundo', () => {
    const w = row();
    w.watch = { x0: 300, y0: 0, x1: 420, y1: 100 }; // mira a la derecha
    const act = activeBodies(w, r);
    expect(act.length).toBe(5);
    expect(act.map((b) => b.id)).toEqual([6, 7, 8, 9, 10]);
  });

  it('el lejano se queda quieto pero envejece; el cercano se mueve', () => {
    const w = row();
    w.watch = { x0: 300, y0: 0, x1: 420, y1: 100 };
    const far = w.bodies[0]!;
    const near = w.bodies[9]!;
    const [fx, nx, age] = [far.x, near.x, far.age];
    for (let i = 0; i < 20; i++) step(w, r);
    expect(far.x).toBe(fx);
    expect(far.age).toBeGreaterThan(age);
    expect(near.x).toBeGreaterThan(nx);
  });
});
