// Fila de opciones del poder elegido (si las tiene), encima de la barra de poderes: un botón por
// opción con la elegida marcada y, encima, el texto de lo que se va a poner.
import type { PowerOption } from '../../input/powers/types';
import { drawText } from '../font';
import { VIEW_H, VIEW_W } from '../screen';
import { barTop } from './hud';
import { MIN_BUTTON, THEME, drawButton, type Rect, type UiFrame } from './widgets';

const MAX_W = 72;
const GAP = 2;

/** Dónde va cada botón: una fila encima de la barra, desde la izquierda. */
export function powerOptionRects(count: number, w = VIEW_W, h = VIEW_H): Rect[] {
  const y = barTop(h) - MIN_BUTTON - 4;
  const avail = w - 4 + GAP;
  const bw = Math.max(MIN_BUTTON, Math.min(MAX_W, Math.floor(avail / Math.max(1, count)) - GAP));
  return Array.from({ length: count }, (_, i) => ({
    x: 2 + i * (bw + GAP),
    y,
    w: bw,
    h: MIN_BUTTON,
  }));
}

export function drawPowerOptions(
  ctx: CanvasRenderingContext2D,
  ui: UiFrame,
  options: readonly PowerOption[],
  chosen: string,
  detail: string,
  onChoose: (id: string) => void,
): void {
  const rects = powerOptionRects(options.length);
  if (detail && rects[0]) drawText(ctx, detail, 4, rects[0].y - 8, THEME.gold);
  options.forEach((o, i) => {
    const r = rects[i]!;
    drawButton(ctx, r, { label: o.label, short: o.short, active: o.id === chosen });
    if (o.color) {
      ctx.fillStyle = o.color;
      ctx.fillRect(r.x + 3, r.y + 3, 4, 4);
    }
    ui.button({ ...r, id: `option:${o.id}`, onPress: () => onChoose(o.id) });
  });
}
