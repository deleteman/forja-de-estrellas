// El salto (fase 11, hito 4): parábola con gravedad, deformación sin cambiar el área y números de
// rules.surface.hop.
import { describe, expect, it } from 'vitest';
import { rules } from '../src/rules/config';
import { hopCycle, hopGravity, hopHeight, hopLaunch, hopPose } from '../src/rules/hop';

const hop = rules.surface.hop;

describe('salto', () => {
  it('la altura sigue la parábola v0·t − g·t²/2 y llega a `height` a mitad del aire', () => {
    const g = hopGravity(hop);
    const v0 = hopLaunch(hop);
    for (let k = 1; k < 10; k++) {
      const t = (hop.air * k) / 10;
      expect(hopHeight(t, hop)).toBeCloseTo(v0 * t - (g * t * t) / 2, 9);
    }
    expect(hopHeight(hop.air / 2, hop)).toBeCloseTo(hop.height, 9);
    expect(hopHeight(0, hop)).toBe(0);
    expect(hopHeight(hop.air, hop)).toBe(0);
    // Simétrica y con la segunda diferencia constante (aceleración = −g): no es un seno.
    const dt = hop.air / 8;
    const second = (t: number) =>
      (hopHeight(t + dt, hop) - 2 * hopHeight(t, hop) + hopHeight(t - dt, hop)) / (dt * dt);
    expect(second(hop.air * 0.3)).toBeCloseTo(-g, 6);
    expect(second(hop.air * 0.5)).toBeCloseTo(-g, 6);
    expect(hopHeight(hop.air * 0.2, hop)).toBeCloseTo(hopHeight(hop.air * 0.8, hop), 9);
  });

  it('la deformación nunca cambia el área: se aplasta al tomar impulso y al caer, se estira en el aire', () => {
    const cycle = hopCycle(hop);
    for (let s = 0; s <= cycle; s += cycle / 50) {
      const p = hopPose(s, hop);
      expect(p.sx * p.sy).toBeCloseTo(1, 9);
    }
    expect(hopPose(hop.crouch * 0.99, hop).sy).toBeLessThan(1);
    expect(hopPose(hop.crouch + hop.air * 0.1, hop).sy).toBeGreaterThan(1);
    expect(hopPose(hop.crouch + hop.air + hop.land * 0.1, hop).sy).toBeLessThan(1);
    expect(hopPose(cycle, hop).sy).toBe(1);
    // Nunca más de lo que dicen squash y stretch.
    for (let s = 0; s <= cycle; s += cycle / 50) {
      const p = hopPose(s, hop);
      expect(p.sy).toBeGreaterThanOrEqual(1 - hop.squash - 1e-9);
      expect(p.sy).toBeLessThanOrEqual(1 + hop.stretch + 1e-9);
    }
  });

  it('avanza del sitio de salida al de llegada solo en el aire', () => {
    expect(hopPose(0, hop).along).toBe(0);
    expect(hopPose(hop.crouch + hop.air / 2, hop).along).toBeCloseTo(0.5, 9);
    expect(hopPose(hop.crouch + hop.air, hop).along).toBe(1);
    expect(hopPose(hop.crouch + hop.air / 2, hop).lift).toBeCloseTo(hop.height, 9);
  });
});
