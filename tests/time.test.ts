import { describe, expect, it } from 'vitest';
import { RealSpeedMeter, TimeControl } from '../src/sim/time';

const opts = {
  stepYears: 1000,
  stepsPerSecond: 60,
  speeds: [1, 10, 100, 1000],
  maxStepsPerFrame: 50,
};

function runSecond(tc: TimeControl, fps = 60) {
  let steps = 0;
  let years = 0;
  for (let i = 0; i < fps; i++) {
    const plan = tc.advance(1000 / fps);
    steps += plan.steps;
    years += plan.steps * plan.yearsPerStep;
  }
  return { steps, years };
}

describe('TimeControl', () => {
  it('a ×1 da stepsPerSecond pasos de stepYears por segundo, sin importar los FPS', () => {
    for (const fps of [30, 60, 120]) {
      const r = runSecond(new TimeControl(opts), fps);
      expect(r.steps).toBe(60);
      expect(r.years).toBeCloseTo(60_000, 3);
    }
  });

  it('a ×10 ejecuta diez veces más pasos', () => {
    const tc = new TimeControl(opts);
    tc.setSpeed(1);
    expect(runSecond(tc).steps).toBe(600);
  });

  it('a ×1000 no pasa de maxStepsPerFrame y alarga los pasos para no perder años', () => {
    const tc = new TimeControl(opts);
    tc.setSpeed(3);
    const plan = tc.advance(1000 / 60);
    expect(plan.steps).toBe(50);
    expect(plan.yearsPerStep).toBeCloseTo(20_000, 3);
    expect(runSecond(tc).years).toBeCloseTo(60_000_000, -2);
  });

  it('en pausa no avanza', () => {
    const tc = new TimeControl(opts);
    tc.togglePause();
    expect(tc.advance(100).steps).toBe(0);
    tc.togglePause();
    expect(tc.advance(100).steps).toBe(6);
  });

  it('elegir velocidad quita la pausa', () => {
    const tc = new TimeControl(opts);
    tc.togglePause();
    tc.setSpeed(2);
    expect(tc.paused).toBe(false);
    expect(tc.speed).toBe(100);
  });

  it('recorta fotogramas larguísimos (volver de otra pestaña)', () => {
    expect(new TimeControl(opts).advance(10_000).steps).toBe(15); // 250 ms
  });

  it('con pasos lentos da menos por fotograma, sin perder años (sim.stepBudgetMs)', () => {
    const tc = new TimeControl({ ...opts, stepBudgetMs: 8 });
    tc.setSpeed(3); // ×1000: querría 1.000 pasos por fotograma, el tope fijo da 50
    expect(tc.stepCap).toBe(50); // sin medir aún
    tc.recordSteps(50, 100); // 2 ms por paso: caben 4
    expect(tc.stepCap).toBe(4);
    const r = runSecond(tc);
    expect(r.steps).toBe(60 * 4);
    expect(r.years).toBeCloseTo(60_000 * 1000, -3);
  });

  it('el tope por tiempo nunca baja de 1 ni pasa de maxStepsPerFrame, y sigue la media', () => {
    const tc = new TimeControl({ ...opts, stepBudgetMs: 8 });
    tc.recordSteps(1, 30); // un paso más lento que el presupuesto entero
    expect(tc.stepCap).toBe(1);
    for (let i = 0; i < 60; i++) tc.recordSteps(10, 0.1); // se vuelve rapidísimo
    expect(tc.stepCap).toBe(50);
    tc.recordSteps(0, 5); // sin pasos no cuenta
    expect(tc.stepCap).toBe(50);
    // A ×1 basta 1 paso por fotograma: el tope no cambia nada.
    const slow = new TimeControl({ ...opts, stepBudgetMs: 8 });
    slow.recordSteps(1, 30);
    expect(runSecond(slow).steps).toBe(60);
  });

  it('sin presupuesto, solo cuenta maxStepsPerFrame (como antes)', () => {
    const tc = new TimeControl(opts);
    tc.recordSteps(1, 1000);
    expect(tc.stepCap).toBe(50);
  });

  it('rechaza configuraciones imposibles', () => {
    expect(() => new TimeControl({ ...opts, stepsPerSecond: 0 })).toThrow();
    expect(() => new TimeControl({ ...opts, maxStepsPerFrame: 0 })).toThrow();
    expect(() => new TimeControl({ ...opts, speeds: [] })).toThrow();
  });
});

describe('RealSpeedMeter', () => {
  it('mide los años por segundo real', () => {
    const m = new RealSpeedMeter(1000);
    // 61 fotogramas para pasar la ventana de 1 s (60 × 16,67 ms suma 999,99 ms).
    for (let i = 0; i < 61; i++) m.tick(1000 / 60, 20_000);
    expect(m.yearsPerSecond).toBeCloseTo(1_200_000, -2);
  });
});
