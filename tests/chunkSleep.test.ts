// Trozos dormidos (fase 8, src/sim/chunkSleep.ts): se difunde lo que se ve, lo que tiene un
// cuerpo cerca y lo tocado hace poco, como mucho chunks.maxAwake; lo dormido no cambia y, al
// despertar, sigue igual que si no hubiera dormido.
import { describe, expect, it } from 'vitest';
import { rules } from '../src/rules/config';
import { createStar } from '../src/sim/bodies';
import { chunkAt, createGas, rebuildDensity, setFlatLayer, type GasGrid } from '../src/sim/chunks';
import { updateChunkSleep, type Watch } from '../src/sim/chunkSleep';
import { addGasAt, cellKey, diffuse, flatLayer, totalGas } from '../src/sim/gas';
import { addStar, createWorld, step } from '../src/sim/world';

const H = [1, 0, 0, 0, 0, 0, 0, 0];
const VIEW: Watch = { x0: 0, y0: 0, x1: 60, y1: 40 }; // trozos 0..1 × 0..1 (+ 1 de margen)
const opts = { size: 32, spawnDensity: rules.chunks.spawnDensity, holdSteps: 10 };

/** Mapa grande con gas en un trozo visible (0, 0) y en uno lejano (10, 8). */
function bigGas(): GasGrid {
  const gas = createGas(512, 384, opts);
  addGasAt(gas, cellKey(10, 10), 2, H);
  addGasAt(gas, cellKey(340, 270), 2, H);
  return gas;
}

const far = (gas: GasGrid) => chunkAt(gas, 10, 8)!;

function run(gas: GasGrid, steps: number, watch: Watch | undefined, bodies = [] as ReturnType<typeof createStar>[]) {
  for (let i = 0; i < steps; i++) {
    updateChunkSleep(gas, bodies, watch, rules);
    diffuse(gas, 0.1);
  }
}

describe('trozos dormidos', () => {
  it('sin nadie mirando, todo despierto (como antes)', () => {
    const gas = bigGas();
    run(gas, 30, undefined);
    expect(far(gas).awake).toBe(true);
  });

  it('lo lejano sin cuerpos duerme cuando pasa lo tocado, y dormido no cambia', () => {
    const gas = bigGas();
    run(gas, opts.holdSteps, VIEW); // lo recién pintado aguanta holdSteps pasos
    expect(far(gas).awake).toBe(false);
    expect(chunkAt(gas, 0, 0)!.awake).toBe(true);
    const frozen = Array.from(far(gas).density);
    run(gas, 50, VIEW);
    expect(Array.from(far(gas).density)).toEqual(frozen);
  });

  it('pintar en un trozo dormido lo despierta', () => {
    const gas = bigGas();
    run(gas, opts.holdSteps + 1, VIEW);
    expect(far(gas).awake).toBe(false);
    addGasAt(gas, cellKey(341, 270), 1, H);
    expect(far(gas).awake).toBe(true);
    run(gas, 1, VIEW);
    expect(far(gas).awake).toBe(true);
  });

  it('un cuerpo cerca lo mantiene despierto', () => {
    const gas = bigGas();
    const star = createStar(1, { mass: 1, x: 345, y: 275 }, rules);
    run(gas, opts.holdSteps + 5, VIEW, [star]);
    expect(far(gas).awake).toBe(true);
  });

  it('al despertar sigue igual que si no hubiera dormido (sin cuerpos)', () => {
    const gas = bigGas();
    run(gas, opts.holdSteps + 1, VIEW);
    const asleep = flatLayer(gas, 0);
    run(gas, 40, VIEW); // dormido: no cambia
    // Copia del gas tal como estaba al dormirse.
    const twin = createGas(512, 384, opts);
    setFlatLayer(twin, 0, asleep);
    rebuildDensity(twin);
    // Ahora se mira allí: los dos evolucionan igual.
    const there: Watch = { x0: 300, y0: 240, x1: 380, y1: 300 };
    run(gas, 20, there);
    run(twin, 20, there);
    const a = flatLayer(gas, 0);
    const b = flatLayer(twin, 0);
    for (let y = 256; y < 288; y++) {
      for (let x = 320; x < 352; x++) expect(a[y * 512 + x]).toBe(b[y * 512 + x]);
    }
  });

  it('nunca más de maxAwake despiertos: primero lo que se ve', () => {
    const gas = createGas(1024, 1024, opts);
    for (let iy = 0; iy < 10; iy++) {
      for (let ix = 0; ix < 10; ix++) addGasAt(gas, cellKey(ix * 32 + 5, iy * 32 + 5), 1, H);
    }
    const r = { ...rules, chunks: { ...rules.chunks, maxAwake: 12 } };
    const watch: Watch = { x0: 0, y0: 0, x1: 40, y1: 40 };
    updateChunkSleep(gas, [], watch, r);
    const awake = [...gas.chunks.values()].filter((c) => c.awake);
    expect(awake.length).toBe(12);
    // Los que se ven (0..1, con margen 0..2) van primero.
    expect(chunkAt(gas, 0, 0)!.awake).toBe(true);
    expect(chunkAt(gas, 2, 2)!.awake).toBe(true);
    expect(chunkAt(gas, 9, 9)!.awake).toBe(false);
  });

  it('un trozo que se duerme vacío se borra; la masa no cambia', () => {
    const gas = bigGas();
    addGasAt(gas, cellKey(200, 200), 1, H);
    const c = chunkAt(gas, 6, 6)!;
    c.groups[0]!.fill(0);
    c.density.fill(0);
    const before = totalGas(gas);
    run(gas, opts.holdSteps + 1, VIEW);
    expect(chunkAt(gas, 6, 6)).toBeUndefined();
    expect(totalGas(gas)).toBeCloseTo(before, 4);
  });

  it('en la partida, el juego mira lo que enseña la cámara y lo lejano deja de difundirse', () => {
    const world = createWorld(rules, 1);
    world.gas = bigGas();
    addStar(world, { mass: 1, x: 20, y: 20 }, rules);
    world.watch = VIEW;
    for (let i = 0; i < rules.chunks.holdSteps + 2; i++) step(world, rules);
    expect(far(world.gas).awake).toBe(false);
  });
});
