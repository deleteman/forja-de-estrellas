// Medición de la simulación (?bench=sim, fase 8): corre en pequeño y su escena es fiable.
import { describe, expect, it } from 'vitest';
import { rules } from '../src/rules/config';
import {
  BENCH_COLS,
  BENCH_ROWS,
  benchReport,
  measureBodies,
  measureGas,
  spreadWorld,
  stepsThatFit,
} from '../src/render/perf/simBench';
import { simBenchFromUrl } from '../src/render/perf/simBenchPage';
import { flatLayer, totalGas } from '../src/sim/gas';
import { handleCollisions } from '../src/sim/interactions';

describe('medición de la simulación', () => {
  it('las estrellas repartidas no se tocan: la medida no las funde', () => {
    const w = spreadWorld(rules, 300, 30);
    expect(w.gas.cols).toBe(BENCH_COLS);
    expect(w.gas.rows).toBe(BENCH_ROWS);
    handleCollisions(w, rules);
    expect(w.bodies.length).toBe(300);
    for (const b of w.bodies) {
      expect(b.x).toBeGreaterThan(0);
      expect(b.x).toBeLessThan(BENCH_COLS);
      expect(b.y).toBeLessThan(BENCH_ROWS);
    }
  });

  it('pone gas solo en manchas (unas 20 de patch × patch celdas)', () => {
    const w = spreadWorld(rules, 10, 10);
    let full = 0;
    for (const d of flatLayer(w.gas, -1)) if (d > 0) full++;
    expect(full).toBeGreaterThan(0);
    expect(full).toBeLessThanOrEqual(20 * 100);
    expect(totalGas(w.gas)).toBeGreaterThan(0);
  });

  it('mide gas y cuerpos y lo cuenta en el texto', () => {
    const g = measureGas(16, 16, 2);
    expect(g.msPerStep).toBeGreaterThanOrEqual(0);
    expect(g.nsPerCell).toBeCloseTo((g.msPerStep * 1e6) / 256);
    const b = measureBodies(rules, 4, 2, 4);
    expect(b.bodies).toBe(4);
    for (const k of ['gravedad', 'choques', 'caníbales', 'deriva', 'difusión']) {
      expect(b.parts[k]).toBeGreaterThanOrEqual(0);
    }
    const text = benchReport([g], [b], rules, 8);
    expect(text).toContain('16×16');
    expect(text).toContain('4: paso');
  });

  it('cuenta cuántos pasos caben en el presupuesto', () => {
    expect(stepsThatFit(0.5, 8)).toBe(16);
    expect(stepsThatFit(3, 8)).toBe(2);
    expect(stepsThatFit(10, 8)).toBe(0);
    expect(stepsThatFit(0, 8)).toBe(Infinity);
  });

  it('se abre con ?bench=sim y no con las otras escenas', () => {
    expect(simBenchFromUrl('?bench=sim')).toBe(true);
    expect(simBenchFromUrl('?bench=region')).toBe(false);
    expect(simBenchFromUrl('')).toBe(false);
  });
});
