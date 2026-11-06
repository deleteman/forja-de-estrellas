// Panel de rendimiento: percentiles de los tiempos de fotograma, líneas del panel y el contador de
// draw calls de WebGL.
import { describe, expect, it } from 'vitest';
import { FrameTimes, formatMB, formatMs } from '../src/render/perf/frameTimes';
import { CANVAS_STATS, PerfMonitor } from '../src/render/perf/perfMonitor';
import { perfLines } from '../src/render/perf/perfOverlay';
import { countDrawCalls, textureMemory } from '../src/render/pixi/pipeline/drawCalls';

describe('FrameTimes', () => {
  it('sin muestras da 0', () => {
    expect(new FrameTimes().percentile(0.5)).toBe(0);
  });

  it('mediana y p95 de las muestras', () => {
    const t = new FrameTimes(100);
    for (let i = 1; i <= 100; i++) t.push(i);
    expect(t.percentile(0.5)).toBe(50);
    expect(t.percentile(0.95)).toBe(95);
    expect(t.percentile(1)).toBe(100);
  });

  it('solo recuerda las últimas N', () => {
    const t = new FrameTimes(4);
    for (const ms of [100, 100, 100, 100, 16, 16, 16, 16]) t.push(ms);
    expect(t.length).toBe(4);
    expect(t.percentile(0.95)).toBe(16);
  });

  it('formatea con coma decimal', () => {
    expect(formatMs(16.666)).toBe('16,7');
    expect(formatMB(1024 * 1024 * 1.5)).toBe('1,5 MB');
  });
});

describe('PerfMonitor y perfLines', () => {
  it('cuenta fps, tiempos y pasos', () => {
    const m = new PerfMonitor();
    for (let i = 0; i < 60; i++) m.record(1000 / 60, 4, 1);
    const n = m.numbers(CANVAS_STATS);
    expect(n.fps).toBeCloseTo(60, 0);
    expect(n.frameP50).toBeCloseTo(16.67, 1);
    expect(n.workP50).toBe(4);
    expect(n.stepsPerSecond).toBeCloseTo(60, 0);
  });

  it('lo que el render no sabe medir sale como «-»', () => {
    const lines = perfLines(new PerfMonitor().numbers(CANVAS_STATS));
    expect(lines[0]).toBe('CANVAS 2D');
    expect(lines).toContain('DRAWS -  TEX -');
  });

  it('con Pixi enseña draw calls y memoria', () => {
    const lines = perfLines(
      new PerfMonitor().numbers({
        label: 'PIXI WEBGL2',
        drawCalls: 3,
        textureBytes: 640 * 256 * 4,
        rebakes: 0,
      }),
    );
    expect(lines).toContain('DRAWS 3  TEX 0,6 MB');
    expect(lines).toContain('REHORNEOS 0/S');
  });

  it('se abre y se cierra', () => {
    const m = new PerfMonitor();
    m.toggle();
    expect(m.open).toBe(true);
    m.toggle();
    expect(m.open).toBe(false);
  });
});

describe('countDrawCalls', () => {
  it('cuenta las llamadas de dibujo sin cambiar lo que hacen', () => {
    const calls: string[] = [];
    const gl = {
      drawElements: (mode: number) => calls.push(`el${mode}`),
      drawArrays: (mode: number) => calls.push(`ar${mode}`),
      clear: () => calls.push('clear'),
    };
    const counter = countDrawCalls(gl);
    gl.drawElements(4);
    gl.drawArrays(5);
    gl.clear();
    expect(counter.count).toBe(2);
    expect(calls).toEqual(['el4', 'ar5', 'clear']);
    counter.reset();
    expect(counter.count).toBe(0);
  });
});

describe('textureMemory', () => {
  it('suma 4 bytes por píxel y se salta los huecos de las texturas destruidas', () => {
    const sources = [
      { pixelWidth: 640, pixelHeight: 256 },
      null,
      undefined,
      { pixelWidth: 2, pixelHeight: 2 },
    ];
    expect(textureMemory(sources)).toBe(640 * 256 * 4 + 16);
    expect(textureMemory([])).toBe(0);
  });
});
