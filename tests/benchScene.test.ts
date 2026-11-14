// Escena de referencia (?bench=region): siempre la misma, con gas, ~100 estrellas de todas las
// fases y una pareja ligada.
import { describe, expect, it } from 'vitest';
import { rules } from '../src/rules/config';
import {
  BENCH_CLEAR_CELLS,
  BENCH_STARS,
  benchFromUrl,
  benchSystemStar,
  buildBenchWorld,
} from '../src/render/perf/benchScene';
import { cellKey, densityAt, metallicity, totalGas } from '../src/sim/gas';

describe('escena de referencia', () => {
  it('es siempre la misma', () => {
    const a = buildBenchWorld(rules);
    const b = buildBenchWorld(rules);
    expect(a.bodies.map((s) => [s.x, s.y, s.mass, s.phase])).toEqual(
      b.bodies.map((s) => [s.x, s.y, s.mass, s.phase]),
    );
    expect(totalGas(a.gas)).toBe(totalGas(b.gas));
  });

  it('tiene unas cien estrellas, de todas las fases que se ven en el mapa, y una pareja', () => {
    const w = buildBenchWorld(rules);
    expect(w.bodies.length).toBeGreaterThanOrEqual(BENCH_STARS);
    const phases = new Set(w.bodies.map((s) => s.phase));
    for (const p of ['main_sequence', 'red_giant', 'white_dwarf', 'neutron_star', 'black_hole']) {
      expect(phases.has(p as never), p).toBe(true);
    }
    expect(w.systems.length).toBeGreaterThanOrEqual(1);
  });

  it('el gas va de pobre en metal a la izquierda a rico a la derecha', () => {
    const w = buildBenchWorld(rules);
    const { cols } = w.gas;
    let left = -1;
    let right = -1;
    for (let x = 0; x < cols; x++) {
      if (densityAt(w.gas, cellKey(x, 10)) > 0.05) {
        if (left < 0) left = metallicity(w.gas, cellKey(x, 10));
        right = metallicity(w.gas, cellKey(x, 10));
      }
    }
    expect(right).toBeGreaterThan(left);
  });

  it('tiene sistemas con planetas, y ?bench=system abre el de la pareja central', () => {
    const w = buildBenchWorld(rules);
    const hosts = new Set(w.planets.map((p) => p.hostId));
    expect(hosts.size).toBeGreaterThanOrEqual(5);
    const id = benchSystemStar(w);
    expect(id).not.toBeNull();
    expect(w.planets.some((p) => p.hostId === id)).toBe(true);
  });

  it('no hay estrellas sueltas cerca de la pareja central', () => {
    const w = buildBenchWorld(rules);
    const { cols, rows } = w.gas;
    const pair = new Set(w.systems[0]!.members.map((m) => m.id));
    for (const b of w.bodies) {
      if (pair.has(b.id)) continue;
      expect(Math.hypot(b.x - cols / 2, b.y - rows / 2)).toBeGreaterThanOrEqual(BENCH_CLEAR_CELLS);
    }
  });

  it('solo se activa con ?bench=region o ?bench=system', () => {
    expect(benchFromUrl('?bench=region')).toBe('region');
    expect(benchFromUrl('?bench=system')).toBe('system');
    expect(benchFromUrl('?renderer=pixi')).toBeNull();
    expect(benchFromUrl('')).toBeNull();
  });
});
