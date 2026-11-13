// Franja del reto en marcha, arriba entre los botones del tiempo y los laterales: el nombre y el
// objetivo, y debajo cuánto queda para la medalla o cómo acabó. Al acabar sale Reintentar.
import { runStatusText, type ChallengeRun } from '../../share/challenge';
import { drawText, wrapText } from '../font';
import { VIEW_W } from '../screen';
import { MEDAL_COLORS } from '../screens/challengesScreen';
import { MIN_BUTTON, THEME, drawButton, drawPanel, type Rect, type UiFrame } from './widgets';

/** Borde derecho de los botones del tiempo (pausa, cuatro velocidades y la grilla). */
export const TIME_BAR_RIGHT = 208;
/** Ancho de la columna de botones laterales, con su margen. */
const SIDE_W = MIN_BUTTON + 6;
const MAX_LINES = 4;

/**
 * Dónde va la franja y su botón Reintentar, para `lines` líneas de texto. `right` es dónde acaba
 * (por defecto, antes de los botones laterales; con el botón Misiones a la vista, antes de él).
 */
export function challengeStripLayout(
  lines: number,
  w = VIEW_W,
  right = w - SIDE_W,
): { panel: Rect; retry: Rect } {
  const x = TIME_BAR_RIGHT;
  const panel = { x, y: 2, w: Math.max(80, right - x), h: 8 + lines * 8 };
  const retry = { x, y: panel.y + panel.h + 2, w: 80, h: MIN_BUTTON };
  return { panel, retry };
}

/** Las líneas de la franja, partidas al ancho que hay: el objetivo y, debajo, el estado. */
export function challengeStripLines(
  run: ChallengeRun,
  year: number,
  w = VIEW_W,
  right?: number,
): { goal: string[]; status: string[] } {
  const inner = challengeStripLayout(1, w, right).panel.w - 8;
  const goal = wrapText(`${run.name}: ${run.challenge.text}`, inner).slice(0, 2);
  const status = wrapText(runStatusText(run, year), inner).slice(0, MAX_LINES - goal.length);
  return { goal, status };
}

export function drawChallengeStrip(
  ctx: CanvasRenderingContext2D,
  ui: UiFrame,
  run: ChallengeRun,
  year: number,
  retry: () => void,
  right?: number,
): void {
  const { goal, status } = challengeStripLines(run, year, VIEW_W, right);
  const { panel, retry: r } = challengeStripLayout(goal.length + status.length, VIEW_W, right);
  ctx.fillStyle = 'rgba(10, 12, 28, 0.8)';
  ctx.fillRect(panel.x, panel.y, panel.w, panel.h);
  drawPanel(ctx, panel);
  const color =
    run.status === 'won'
      ? MEDAL_COLORS[run.medal!]
      : run.status === 'failed'
        ? THEME.warn
        : THEME.dim;
  [...goal, ...status].forEach((line, i) => {
    drawText(ctx, line, panel.x + 4, panel.y + 5 + i * 8, i < goal.length ? THEME.gold : color);
  });
  if (run.status !== 'playing') {
    drawButton(ctx, r, { label: 'Reintentar', active: true });
    ui.button({ ...r, id: 'challenge:retry', onPress: retry });
  }
}
