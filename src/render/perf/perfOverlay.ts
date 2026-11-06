// Panel de rendimiento (tecla `f`, o tocar el FPS de la esquina): fps, ms por fotograma (mediana y
// p95), lo que tarda el trabajo de cada fotograma, pasos de simulación por segundo y lo que sepa
// medir el render (draw calls, memoria de texturas, trozos rehorneados). Mismo panel para Canvas y
// para Pixi, para comparar los dos con la misma partida. Se dibuja en el lienzo de la interfaz.
import type { RenderStats } from '../Renderer';
import { drawText } from '../font';
import { VIEW_W } from '../screen';
import { THEME, drawPanel } from '../ui/widgets';
import { formatMB, formatMs } from './frameTimes';

export interface PerfNumbers {
  fps: number;
  /** Intervalo entre fotogramas, en ms. */
  frameP50: number;
  frameP95: number;
  /** Lo que tarda el trabajo del fotograma (simulación + dibujo en la CPU), en ms. */
  workP50: number;
  stepsPerSecond: number;
  render: RenderStats;
}

/** Las líneas del panel. Puro. */
export function perfLines(n: PerfNumbers): string[] {
  const dash = (v: number | null, f: (v: number) => string) => (v === null ? '-' : f(v));
  return [
    n.render.label,
    `${Math.round(n.fps)} FPS  ${formatMs(n.frameP50)} MS  P95 ${formatMs(n.frameP95)}`,
    `TRABAJO ${formatMs(n.workP50)} MS  PASOS ${Math.round(n.stepsPerSecond)}/S`,
    `DRAWS ${dash(n.render.drawCalls, String)}  TEX ${dash(n.render.textureBytes, formatMB)}`,
    `REHORNEOS ${dash(n.render.rebakes, String)}/S`,
  ];
}

export const PERF_LINE = 7;

/** Dibuja el panel arriba, en el centro. */
export function drawPerfOverlay(ctx: CanvasRenderingContext2D, n: PerfNumbers): void {
  const lines = perfLines(n);
  const w = 128;
  const h = lines.length * PERF_LINE + 4;
  const x = Math.round((VIEW_W - w) / 2);
  const y = 2;
  drawPanel(ctx, { x, y, w, h });
  lines.forEach((line, i) => {
    drawText(ctx, line, x + 4, y + 3 + i * PERF_LINE, i === 0 ? THEME.gold : THEME.text);
  });
}
