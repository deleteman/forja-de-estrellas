// Gravedad entre cuerpos con alcance máximo.
import { describe, expect, it } from 'vitest';
import { rules } from '../src/rules/config';
import { gravityFactor, gravityReach } from '../src/rules/physics';
import { setCircularOrbit } from '../src/sim/godPowers';
import { applyGravity, moveBodies } from '../src/sim/gravity';
import { addStar, createWorld } from '../src/sim/world';

const { gravityRange, gravityFade } = rules.physics;

describe('alcance de la gravedad', () => {
  it('entera hasta gravityRange, se apaga en gravityFade y luego es 0', () => {
    expect(gravityReach(0, rules)).toBe(1);
    expect(gravityReach(gravityRange, rules)).toBe(1);
    expect(gravityReach(gravityRange + gravityFade / 2, rules)).toBeCloseTo(0.5);
    expect(gravityReach(gravityRange + gravityFade, rules)).toBe(0);
    expect(gravityReach(1000, rules)).toBe(0);
  });

  it('el factor es G / (d² + ε²)^1,5 dentro del alcance', () => {
    const g = rules.physics.gravity * rules.laws.gravity;
    const s2 = 9 + rules.physics.softening ** 2;
    expect(gravityFactor(3, 0, rules)).toBeCloseTo(g / s2 ** 1.5, 12);
    expect(gravityFactor(0, gravityRange + gravityFade + 1, rules)).toBe(0);
  });

  it('dos soles lejanos no se mueven; dos cercanos se acercan', () => {
    const world = createWorld(rules);
    const far = gravityRange + gravityFade + 5;
    const a = addStar(world, { mass: 1, x: 20, y: 32 }, rules);
    const b = addStar(world, { mass: 1, x: 20 + far, y: 32 }, rules);
    const c = addStar(world, { mass: 1, x: 80, y: 10 }, rules);
    const d = addStar(world, { mass: 1, x: 84, y: 10 }, rules);
    for (let i = 0; i < 600; i++) {
      applyGravity(world.bodies, rules);
      moveBodies(world.bodies, rules, world.gas.cols, world.gas.rows);
    }
    expect(b.x - a.x).toBeCloseTo(far, 9);
    expect(d.x - c.x).toBeLessThan(4);
  });

  it('no hay órbita fuera del alcance', () => {
    const world = createWorld(rules);
    const sun = addStar(world, { mass: 20, x: 10, y: 32 }, rules);
    const far = addStar(world, { mass: 0.1, x: 10 + gravityRange + gravityFade + 1, y: 32 }, rules);
    expect(setCircularOrbit(world, rules, far, sun)).toBe(false);
  });
});
