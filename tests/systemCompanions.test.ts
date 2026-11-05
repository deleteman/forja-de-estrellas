// Las compañeras en la vista de sistema siguen el giro del mapa: la pareja cerrada baila con su
// ángulo de verdad, las lejanas se miran desde el centro del sistema (sin bucles) y van en una
// elipse que cabe en pantalla (sin pegarse a los bordes).
import { describe, expect, it } from 'vitest';
import { farAngle, farPoint, pairOffsets } from '../src/render/screens/systemCompanions';
import { VIEW_H, VIEW_W } from '../src/render/screen';
import type { SystemFrame } from '../src/render/systemGeometry';
import type { Body } from '../src/sim/bodies';

const star = (id: number, x: number, y: number, mass = 1) => ({ id, x, y, mass }) as Body;

describe('compañeras en la vista de sistema', () => {
  it('la pareja cerrada baila con el ángulo que tiene en el mapa, la ligera más lejos', () => {
    const host = star(1, 10, 10, 3);
    const partner = star(2, 10, 12, 1);
    const [hx, hy, px, py] = pairOffsets(host, partner);
    // La pareja está «abajo» en el mapa: la compañera va abajo y la del centro arriba.
    expect(hx).toBeCloseTo(0, 6);
    expect(px).toBeCloseTo(0, 6);
    expect(py).toBeGreaterThan(0);
    expect(hy).toBeLessThan(0);
    expect(Math.abs(py)).toBeCloseTo(3 * Math.abs(hy), 6);
    // Sin reloj: mientras el mapa no se mueve (pausa), la vista tampoco.
    expect(pairOffsets(host, partner)).toEqual([hx, hy, px, py]);
  });

  it('desde una estrella de fuera, la pareja central se mira desde su centro: gire como gire', () => {
    const sys = { x: 50, y: 50 };
    const core = new Set([1, 2]);
    const outer = star(3, 80, 50);
    const at = (a: number) => [
      star(1, 50 + Math.cos(a) * 2, 50 + Math.sin(a) * 2),
      star(2, 50 - Math.cos(a) * 2, 50 - Math.sin(a) * 2),
    ];
    for (const a of [0, 1, 2.5, 4]) {
      for (const b of at(a)) expect(farAngle(sys, outer, b, core)).toBeCloseTo(Math.PI, 6);
    }
    // Y desde la pareja, la de fuera está en su dirección desde el centro.
    const [a] = at(1);
    expect(farAngle(sys, a!, outer, core)).toBeCloseTo(0, 6);
    // Las dos de una pareja abierta: la dirección de verdad entre ellas.
    const [p, q] = at(Math.PI / 2);
    expect(farAngle(sys, p!, q!, core)).toBeCloseTo(-Math.PI / 2, 6);
  });

  it('las lejanas van en una elipse dentro de la pantalla, sin saltos ni esquinas', () => {
    const f: SystemFrame = { cx: VIEW_W / 2, cy: VIEW_H / 2, rMin: 12, rMax: 500, scale: 1 };
    const pts: Array<[number, number]> = [];
    for (let i = 0; i < 72; i++) pts.push(farPoint((i / 72) * Math.PI * 2, f));
    for (const [x, y] of pts) {
      expect(x).toBeGreaterThanOrEqual(30);
      expect(x).toBeLessThanOrEqual(VIEW_W - 60);
      expect(y).toBeGreaterThanOrEqual(44);
    }
    // Cada paso de 5° mueve el punto (nunca se queda quieto pegado a un borde) y sin saltos.
    for (let i = 0; i < pts.length; i++) {
      const [x0, y0] = pts[i]!;
      const [x1, y1] = pts[(i + 1) % pts.length]!;
      const d = Math.hypot(x1 - x0, y1 - y0);
      expect(d).toBeGreaterThan(0);
      expect(d).toBeLessThan(20);
    }
  });

  it('un sistema pequeño deja sus compañeras cerca, a su tamaño', () => {
    const f: SystemFrame = { cx: VIEW_W / 2, cy: VIEW_H / 2, rMin: 12, rMax: 40, scale: 1 };
    const [x, y] = farPoint(0, f);
    expect(x).toBe(Math.round(f.cx + 50));
    expect(y).toBe(Math.round(f.cy));
  });
});
