// Lo que mide el panel de rendimiento a lo largo de los fotogramas: intervalo entre fotogramas,
// tiempo de trabajo de cada uno y pasos de simulación por segundo. El juego lo alimenta en cada
// fotograma; el panel solo se dibuja si está abierto.
import type { RenderStats } from '../Renderer';
import { RateMeter } from '../fps';
import { FrameTimes } from './frameTimes';
import type { PerfNumbers } from './perfOverlay';

/** Lo que enseña el panel con el render de Canvas 2D, que no sabe contar draw calls ni texturas. */
export const CANVAS_STATS: RenderStats = {
  label: 'CANVAS 2D',
  drawCalls: null,
  textureBytes: null,
  rebakes: null,
};

export class PerfMonitor {
  open = false;
  private readonly frames = new FrameTimes();
  private readonly work = new FrameTimes();
  private readonly fps = new RateMeter();
  private readonly steps = new RateMeter();

  toggle(): void {
    this.open = !this.open;
  }

  /** Un fotograma: dtMs desde el anterior, workMs que tardó y cuántos pasos dio la simulación. */
  record(dtMs: number, workMs: number, steps: number): void {
    this.frames.push(dtMs);
    this.work.push(workMs);
    this.fps.tick(dtMs);
    this.steps.tick(dtMs, steps);
  }

  numbers(render: RenderStats): PerfNumbers {
    return {
      fps: this.fps.rate,
      frameP50: this.frames.percentile(0.5),
      frameP95: this.frames.percentile(0.95),
      workP50: this.work.percentile(0.5),
      stepsPerSecond: this.steps.rate,
      render,
    };
  }
}
