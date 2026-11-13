// Misiones en el mapa: un botón «Misiones» a la izquierda del Menú (arriba a la derecha) que
// despliega debajo las tres más cercanas con su pista y el polvo que dan. Tocar una abre su ficha
// en la pantalla de logros (con la condición completa).
import type { AchievementDef } from '../../achievements/tracker';
import { drawText } from '../font';
import { VIEW_W } from '../screen';
import {
  MIN_BUTTON,
  THEME,
  drawButton,
  drawPanel,
  fitLabel,
  type Rect,
  type UiFrame,
} from './widgets';

export const MISSIONS_BUTTON_W = 56;
const PANEL_W = 170;
const ROW_H = 20;

/** Botón (a la izquierda del Menú), panel desplegado debajo y una fila por misión. */
export function missionsLayout(
  count: number,
  w = VIEW_W,
): { button: Rect; panel: Rect; rows: Rect[] } {
  const menuX = w - MIN_BUTTON - 2;
  const button = { x: menuX - 2 - MISSIONS_BUTTON_W, y: 2, w: MISSIONS_BUTTON_W, h: MIN_BUTTON };
  // El panel acaba antes de la columna de botones laterales.
  const right = menuX - 4;
  const panel = {
    x: right - PANEL_W,
    y: button.y + button.h + 2,
    w: PANEL_W,
    h: 4 + count * ROW_H,
  };
  const rows = Array.from({ length: count }, (_, i) => ({
    x: panel.x + 2,
    y: panel.y + 2 + i * ROW_H,
    w: panel.w - 4,
    h: ROW_H,
  }));
  return { button, panel, rows };
}

export interface MissionsActions {
  open: boolean;
  toggle(): void;
  /** Abre la ficha de ese logro. */
  show(def: AchievementDef): void;
}

/** Una misión tal como se dibuja: su logro, su fila (con decimales si se mueve) y su opacidad. */
export interface ShownMission {
  def: AchievementDef;
  row: number;
  alpha: number;
  /** Se está yendo: no se puede tocar. */
  leaving: boolean;
}

/** Rectángulo de una fila que puede estar a medio camino entre dos. */
export function missionRowRect(row: number, count: number, w = VIEW_W): Rect {
  const first = missionsLayout(count, w).rows[0] ?? { x: 0, y: 0, w: 0, h: ROW_H };
  return { ...first, y: first.y + row * ROW_H };
}

export function drawMissions(
  ctx: CanvasRenderingContext2D,
  ui: UiFrame,
  shown: readonly ShownMission[],
  /** Filas del panel (las misiones de ahora). */
  count: number,
  actions: MissionsActions,
): void {
  const { button, panel } = missionsLayout(count);
  drawButton(ctx, button, { label: 'Misiones', active: actions.open });
  ui.button({ ...button, id: 'missions', onPress: actions.toggle });
  if (!actions.open || count === 0) return;
  ctx.fillStyle = 'rgba(10, 12, 28, 0.85)';
  ctx.fillRect(panel.x, panel.y, panel.w, panel.h);
  drawPanel(ctx, panel);
  const alpha = ctx.globalAlpha;
  for (const m of shown) {
    const r = missionRowRect(m.row, count);
    ctx.globalAlpha = alpha * m.alpha;
    drawText(ctx, fitLabel([m.def.name], r.w - 30), r.x + 4, r.y + 3, THEME.gold);
    drawText(ctx, `+${m.def.points}`, r.x + r.w - 4, r.y + 3, THEME.dim, 1, 'right');
    const hint = fitLabel([m.def.hint || m.def.how || ''], r.w - 8);
    drawText(ctx, hint, r.x + 4, r.y + 11, THEME.text);
    // Se toca en su fila de destino: la que se va ya no.
    if (!m.leaving) {
      const at = missionRowRect(Math.round(m.row), count);
      ui.button({ ...at, id: `mission:${m.def.id}`, onPress: () => actions.show(m.def) });
    }
  }
  ctx.globalAlpha = alpha;
}
