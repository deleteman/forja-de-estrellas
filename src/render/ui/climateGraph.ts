// Gráfica de clima de la pestaña Vida (fase 9), debajo de la de población: el clima de cada
// muestra de `planet.stats` en barras desde el 0, cálidas hacia arriba y frías hacia abajo, con
// las rayas de ±`warnAtC` (donde empieza a pasar algo). Las cuentas son puras; el dibujo, aparte.
import { CLIMATE } from '../../rules/climate';
import type { PopulationSample } from '../../rules/population';
import { drawText, measureText } from '../font';
import { CLIMATE_COLD, CLIMATE_WARM, climateDegrees } from './climateText';
import type { LifeRow } from './lifeTab';
import { THEME } from './widgets';

const LINE = 8;
export const CLIMATE_GRAPH_H = 30;

/** Los grados de las muestras que los tienen (las de partidas viejas no). */
export function climateSeries(samples: readonly PopulationSample[]): number[] {
  const out: number[] = [];
  for (const s of samples) if (s[3] !== undefined) out.push(s[3]);
  return out;
}

/** ¿Hay gráfica? Con dos muestras de clima o más y alguna fuera de 0. */
export function climateGraphShown(series: readonly number[]): boolean {
  return series.length > 1 && series.some((c) => Math.abs(c) >= 0.05);
}

/** Grados de arriba (y de abajo) de la gráfica: lo más lejos del 0, y al menos `warnAtC`. */
export function climateSpan(series: readonly number[], data = CLIMATE): number {
  let span = data.warnAtC ?? 1;
  for (const c of series) span = Math.max(span, Math.abs(c));
  return span;
}

/** Alto de la barra en píxeles desde la raya del 0 (+ arriba, − abajo); `half` es media gráfica. */
export function climateBarPx(c: number, span: number, half: number): number {
  if (span <= 0) return 0;
  const px = Math.round((Math.abs(c) / span) * half);
  return Math.sign(c) * Math.min(half, px);
}

/** La fila de la pestaña, o null si no hay nada que enseñar. */
export function climateGraphRow(
  samples: readonly PopulationSample[],
  data = CLIMATE,
): LifeRow | null {
  const series = climateSeries(samples);
  if (!climateGraphShown(series)) return null;
  const span = climateSpan(series, data);
  const warn = data.warnAtC;
  const now = series[series.length - 1]!;
  return {
    h: CLIMATE_GRAPH_H + LINE + 2,
    draw(ctx, x, y, w) {
      drawText(ctx, 'Clima', x, y, THEME.dim);
      const label = climateDegrees(now);
      const color = now > 0 ? CLIMATE_WARM : now < 0 ? CLIMATE_COLD : THEME.text;
      drawText(ctx, label, x + w - measureText(label), y, color);
      const gy = y + LINE;
      ctx.fillStyle = '#1a1e3a';
      ctx.fillRect(x, gy, w, CLIMATE_GRAPH_H);
      const half = Math.floor((CLIMATE_GRAPH_H - 2) / 2);
      const zero = gy + 1 + half;
      // Rayas de ±warnAtC, punteadas, y la del 0 entera.
      if (warn !== undefined) {
        const d = climateBarPx(warn, span, half);
        ctx.fillStyle = CLIMATE_WARM;
        for (let i = 0; i < w; i += 3) ctx.fillRect(x + i, zero - d, 1, 1);
        ctx.fillStyle = CLIMATE_COLD;
        for (let i = 0; i < w; i += 3) ctx.fillRect(x + i, zero + d, 1, 1);
      }
      ctx.fillStyle = THEME.dim;
      ctx.fillRect(x, zero, w, 1);
      for (let i = 0; i < w; i++) {
        const c = series[Math.min(series.length - 1, Math.floor((i / w) * series.length))]!;
        const b = climateBarPx(c, span, half);
        if (b === 0) continue;
        ctx.fillStyle = b > 0 ? CLIMATE_WARM : CLIMATE_COLD;
        if (b > 0) ctx.fillRect(x + i, zero - b, 1, b);
        else ctx.fillRect(x + i, zero + 1, 1, -b);
      }
    },
  };
}
