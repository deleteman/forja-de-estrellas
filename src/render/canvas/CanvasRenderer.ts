// La escena con el Canvas 2D de siempre, detrás de la misma interfaz que Pixi. Dibuja en el lienzo
// de la interfaz, antes que ella. Las vistas de sistema y superficie (view: 'canvas') aún las
// pinta el juego directamente.
import type { SimEvent } from '../../sim/events';
import type { GasGrid } from '../../sim/gas';
import type { RenderStats, SceneFrame, SceneRenderer } from '../Renderer';
import { GasLayer } from '../gasLayer';
import { CANVAS_STATS } from '../perf/perfMonitor';
import { drawRegion } from '../region/drawRegion';
import { CanvasPainter } from './CanvasPainter';

export class CanvasRenderer implements SceneRenderer {
  readonly kind = 'canvas' as const;
  private readonly painter: CanvasPainter;

  constructor(
    private readonly ctx: CanvasRenderingContext2D,
    gas: GasGrid,
  ) {
    this.painter = new CanvasPainter(ctx, new GasLayer(gas));
  }

  resize(): void {
    // El lienzo de la interfaz ya cambia de tamaño solo (screen.ts).
  }

  onEvent(e: SimEvent): void {
    void e; // Los efectos del mapa viven en el juego (fx/Effects.ts) y los comparten los dos renders.
  }

  render(frame: SceneFrame): void {
    if (frame.view !== 'region') return;
    const { ctx } = this;
    ctx.save();
    ctx.translate(frame.shake[0], frame.shake[1]);
    drawRegion(this.painter, frame);
    ctx.restore();
  }

  stats(): RenderStats {
    return CANVAS_STATS;
  }

  destroy(): void {}
}
