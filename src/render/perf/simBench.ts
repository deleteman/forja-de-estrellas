// Medición de la simulación para decidir el universo grande (fase 8): cuánto cuesta el gas por
// celda y cada parte del paso por cuerpo, con las funciones reales. No dibuja: devuelve números.
// La abre ?bench=sim (main.ts) para medir en el móvil; las pruebas la corren en pequeño.
import type { Rules } from '../../rules/config';
import { addGasAt, cellKey, createGas, diffuse } from '../../sim/gas';
import { applyGravity, driftGas } from '../../sim/gravity';
import { handleCannibals, handleCollisions } from '../../sim/interactions';
import { updateAccretion } from '../../sim/accretion';
import { updateStars } from '../../sim/starUpdate';
import { addStar, createWorld, step, type World } from '../../sim/world';

/** Mezcla de la escena: todas las capas de grupos y marcas con algo, como un mapa ya jugado. */
const MIX = [0.7, 0.28, 0.01, 0.005, 0.001, 0, 0, 0, 0.1, 0.002, 0.001];

/** Mapa de la medición de cuerpos: grande para que las estrellas repartidas no se toquen. */
export const BENCH_COLS = 512;
export const BENCH_ROWS = 384;

export interface GasSample {
  cols: number;
  rows: number;
  msPerStep: number;
  nsPerCell: number;
}

export interface BodySample {
  bodies: number;
  /** Milisegundos por paso de cada parte, y del paso entero. */
  parts: Record<string, number>;
  stepMs: number;
}

export interface SimBenchOptions {
  gasSizes: number[][];
  bodyCounts: number[];
  /** Repeticiones por medida (más = más estable, más lento). */
  reps: number;
  /** Lado de las manchas de gas del mapa de cuerpos (20 manchas, ~10 % del mapa). */
  patch: number;
}

export const PHONE_BENCH: SimBenchOptions = {
  gasSizes: [
    [96, 64],
    [256, 192],
    [512, 384],
  ],
  bodyCounts: [50, 100, 200, 300, 500],
  reps: 30,
  patch: 30,
};

function timeMs(fn: () => void, reps: number): number {
  for (let i = 0; i < Math.max(10, Math.min(30, reps)); i++) fn();
  const t = performance.now();
  for (let i = 0; i < reps; i++) fn();
  return (performance.now() - t) / reps;
}

/** Difusión de una rejilla llena de gas (todas las capas activas). */
export function measureGas(cols: number, rows: number, reps: number): GasSample {
  const gas = createGas(cols, rows);
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) addGasAt(gas, cellKey(x, y), 0.5, MIX);
  const msPerStep = timeMs(() => diffuse(gas, 0.002), reps);
  return { cols, rows, msPerStep, nsPerCell: (msPerStep * 1e6) / (cols * rows) };
}

/** Un mundo grande con n estrellas en cuadrícula (sin tocarse) y gas en manchas. */
export function spreadWorld(rules: Rules, n: number, patch: number): World {
  const world = createWorld(rules, 3);
  world.gas = createGas(BENCH_COLS, BENCH_ROWS);
  for (let k = 0; k < 20; k++) {
    const ox = (k * 97) % (BENCH_COLS - patch);
    const oy = (k * 53) % (BENCH_ROWS - patch);
    for (let y = 0; y < patch; y++) {
      for (let x = 0; x < patch; x++) addGasAt(world.gas, cellKey(ox + x, oy + y), 0.4, MIX);
    }
  }
  const side = Math.ceil(Math.sqrt(n));
  const gapX = (BENCH_COLS - 16) / side;
  const gapY = (BENCH_ROWS - 16) / side;
  for (let k = 0; k < n; k++) {
    addStar(
      world,
      { mass: 0.3 + (k % 4) * 0.4, x: 8 + (k % side) * gapX, y: 8 + Math.floor(k / side) * gapY },
      rules,
    );
  }
  return world;
}

/** Cada parte del paso con n cuerpos repartidos, y el paso entero. */
export function measureBodies(rules: Rules, n: number, reps: number, patch: number): BodySample {
  const world = spreadWorld(rules, n, patch);
  const parts: Record<string, number> = {
    gravedad: timeMs(() => applyGravity(world.bodies, rules), reps),
    choques: timeMs(() => handleCollisions(world, rules), reps),
    caníbales: timeMs(() => handleCannibals(world, rules, rules.sim.stepYears), reps),
    deriva: timeMs(() => driftGas(world.gas, world.bodies, rules), reps),
    acreción: timeMs(() => updateAccretion(world, rules), reps),
    estrellas: timeMs(() => updateStars(world, rules, rules.sim.stepYears, 0), reps),
    difusión: timeMs(() => diffuse(world.gas, rules.gas.diffusion), reps),
  };
  const stepMs = timeMs(() => step(world, rules), reps);
  return { bodies: world.bodies.length, parts, stepMs };
}

/**
 * Pasos que caben en `budgetMs` de un fotograma: a ×1 hace falta 1 y a la mayor velocidad
 * `sim.maxStepsPerFrame`. Con esto se lee qué velocidad aguanta cada caso.
 */
export function stepsThatFit(stepMs: number, budgetMs: number): number {
  return stepMs > 0 ? Math.floor(budgetMs / stepMs) : Infinity;
}

/** Texto de los resultados, para la pantalla del móvil o la consola. */
export function benchReport(
  gas: GasSample[],
  bodies: BodySample[],
  rules: Rules,
  budgetMs: number,
): string {
  const lines = [`Simulación · presupuesto ${budgetMs} ms por fotograma`, '', 'Gas (difusión, mapa lleno)'];
  for (const g of gas) {
    lines.push(
      `  ${g.cols}×${g.rows}: ${g.msPerStep.toFixed(2)} ms/paso · ${g.nsPerCell.toFixed(1)} ns/celda`,
    );
  }
  lines.push('', `Cuerpos repartidos en ${BENCH_COLS}×${BENCH_ROWS} (ms por paso)`);
  const max = rules.sim.maxStepsPerFrame;
  for (const b of bodies) {
    const parts = Object.entries(b.parts)
      .map(([k, v]) => `${k} ${v.toFixed(2)}`)
      .join(' · ');
    const fit = stepsThatFit(b.stepMs, budgetMs);
    lines.push(`  ${b.bodies}: paso ${b.stepMs.toFixed(2)} → caben ${Math.min(fit, 999)} pasos (máx. ${max})`);
    lines.push(`     ${parts}`);
  }
  return lines.join('\n');
}
