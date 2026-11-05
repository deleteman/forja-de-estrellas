// Con el pincel Tribu elegido, una fila de botones encima de la barra para elegir la personalidad
// de la tribu que se va a poner: Al azar o una de rules.life.personalities. La elección se
// recuerda (la guarda la vista de superficie) hasta que se cambie.
import type { Rules } from '../../rules/config';
import { VIEW_H, VIEW_W } from '../screen';
import { MIN_BUTTON, drawButton, type Rect, type UiFrame } from '../ui/widgets';

/** Id del botón «Al azar» (la personalidad sale como en la fase 4). */
export const RANDOM_PERSONALITY = 'random';

export interface TribeOption {
  id: string;
  label: string;
}

/** Al azar primero y luego las personalidades, con su nombre en mayúscula. */
export function tribeOptions(rules: Rules): TribeOption[] {
  return [
    { id: RANDOM_PERSONALITY, label: 'Al azar' },
    ...rules.life.personalities.map((p) => ({
      id: p.id,
      label: p.label.charAt(0).toUpperCase() + p.label.slice(1),
    })),
  ];
}

/** Dónde va cada botón: a la derecha de Atrás y el zoom, una fila encima de la barra. */
export function tribeOptionRects(count: number, left: number): Rect[] {
  const y = VIEW_H - 2 * MIN_BUTTON - 6;
  const avail = VIEW_W - 2 - left;
  const w = Math.max(MIN_BUTTON, Math.min(56, Math.floor(avail / Math.max(1, count)) - 2));
  return Array.from({ length: count }, (_, i) => ({ x: left + i * (w + 2), y, w, h: MIN_BUTTON }));
}

export function drawTribeOptions(
  ctx: CanvasRenderingContext2D,
  ui: UiFrame,
  rules: Rules,
  left: number,
  chosen: string,
  onChoose: (id: string) => void,
): void {
  const options = tribeOptions(rules);
  const rects = tribeOptionRects(options.length, left);
  options.forEach((o, i) => {
    const r = rects[i]!;
    drawButton(ctx, r, { label: o.label, short: o.label.slice(0, 6), active: o.id === chosen });
    ui.button({ ...r, id: `surface:personality:${o.id}`, onPress: () => onChoose(o.id) });
  });
}
