// Pantalla de retos (sección 12 del GDD): los retos incluidos con su objetivo y la mejor medalla
// conseguida. Tocar uno abre su ficha (descripción, objetivo, restricciones y tiempos de las
// medallas) con el botón Jugar, que empieza un universo nuevo con ese reto.
import { MEDAL_NAMES, limitTexts, medalTimesText, type Medal } from '../../share/challenge';
import type { IncludedScenario } from '../../share/included';
import { drawText, wrapText } from '../font';
import { VIEW_H, VIEW_W } from '../screen';
import {
  MIN_BUTTON,
  THEME,
  drawButton,
  drawPanel,
  drawScreen,
  fitLabel,
  type Rect,
  type UiFrame,
} from '../ui/widgets';

/** Colores de las medallas. */
export const MEDAL_COLORS: Record<Medal, string> = {
  gold: '#f0c040',
  silver: '#c8d0dc',
  bronze: '#c87838',
};

const TOP = 40;
const ROW_H = 30;
const GAP = 2;

/** Filas de la lista, una debajo de otra, a todo lo ancho. */
export function challengeRows(count: number, w = VIEW_W): Rect[] {
  return Array.from({ length: count }, (_, i) => ({
    x: 4,
    y: TOP + i * (ROW_H + GAP),
    w: w - 8,
    h: ROW_H,
  }));
}

/** «Restricciones: Solo 2 estrellas · Sin cometas» (o que no hay). */
export function limitsLine(s: IncludedScenario): string {
  const limits = s.challenge ? limitTexts(s.challenge) : [];
  return limits.length ? `Restricciones: ${limits.join(' · ')}` : 'Sin restricciones';
}

/** «Tu mejor medalla: oro» o «Todavía sin medalla». */
export function bestText(medal: Medal | undefined): string {
  return medal ? `Tu mejor medalla: ${MEDAL_NAMES[medal]}` : 'Todavía sin medalla';
}

/** Las líneas de la ficha de un reto (sin el título). */
export function challengeDetailLines(s: IncludedScenario, best: Medal | undefined): string[] {
  const c = s.challenge!;
  return [
    s.description,
    `Objetivo: ${c.text}`,
    limitsLine(s),
    'Las leyes son las del reto: cambiarlas lo anula.',
    medalTimesText(c.medalsMy),
    bestText(best),
  ];
}

export interface ChallengesActions {
  best(id: string): Medal | undefined;
  play(s: IncludedScenario): void;
  close(): void;
}

/** Medallita redonda de 8 × 8 (hueca si no se ha conseguido). */
function drawMedalDot(ctx: CanvasRenderingContext2D, x: number, y: number, medal?: Medal) {
  ctx.fillStyle = medal ? MEDAL_COLORS[medal] : '#2e3250';
  ctx.fillRect(x + 1, y, 6, 8);
  ctx.fillRect(x, y + 1, 8, 6);
  if (!medal) {
    ctx.fillStyle = '#0a0c1c';
    ctx.fillRect(x + 2, y + 2, 4, 4);
  }
}

export class ChallengesScreen {
  open = false;
  /** Reto con la ficha abierta. */
  selected: string | null = null;

  draw(
    ctx: CanvasRenderingContext2D,
    ui: UiFrame,
    list: readonly IncludedScenario[],
    actions: ChallengesActions,
  ): void {
    drawScreen(ctx, ui, VIEW_W, VIEW_H);
    drawText(ctx, 'Retos', 8, 8, THEME.gold, 2);
    const won = list.filter((s) => actions.best(s.id)).length;
    drawText(ctx, `Completados: ${won} de ${list.length}`, 8, 24, THEME.text);
    const close = { x: VIEW_W - 34, y: 2, w: MIN_BUTTON, h: MIN_BUTTON };
    drawButton(ctx, close, { icon: 'close' });
    ui.button({ ...close, id: 'challenges:close', onPress: actions.close });

    const rows = challengeRows(list.length);
    list.forEach((s, i) => {
      const r = rows[i]!;
      const best = actions.best(s.id);
      drawButton(ctx, r, { active: this.selected === s.id });
      drawMedalDot(ctx, r.x + 6, r.y + 7, best);
      drawText(ctx, s.name, r.x + 20, r.y + 7, best ? THEME.gold : THEME.text);
      const goal = fitLabel([`${s.challenge!.text} · ${limitsLine(s)}`], r.w - 28);
      drawText(ctx, goal, r.x + 20, r.y + 17, THEME.dim);
      ui.button({ ...r, id: `challenges:${s.id}`, onPress: () => (this.selected = s.id) });
    });

    const chosen = list.find((s) => s.id === this.selected);
    if (chosen) this.drawDetail(ctx, ui, chosen, actions);
  }

  private drawDetail(
    ctx: CanvasRenderingContext2D,
    ui: UiFrame,
    s: IncludedScenario,
    actions: ChallengesActions,
  ): void {
    const w = Math.min(300, VIEW_W - 16);
    const lines = challengeDetailLines(s, actions.best(s.id)).flatMap((l) => wrapText(l, w - 20));
    const h = Math.min(VIEW_H - 40, 64 + lines.length * 8);
    const x = Math.round((VIEW_W - w) / 2);
    const y = Math.max(36, Math.round((VIEW_H - h) / 2));
    // Tocar fuera cierra la ficha.
    ui.button({
      x: 0,
      y: 36,
      w: VIEW_W,
      h: VIEW_H - 36,
      id: 'challenges:out',
      onPress: () => (this.selected = null),
    });
    ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
    ctx.fillRect(0, 36, VIEW_W, VIEW_H - 36);
    ctx.fillStyle = '#0a0c1c';
    ctx.fillRect(x, y, w, h);
    drawPanel(ctx, { x, y, w, h });
    ui.button({ x, y, w, h, id: 'challenges:detail', onPress: () => {} });

    drawText(ctx, s.name, x + 10, y + 10, THEME.gold, 2);
    let ty = y + 26;
    for (const line of lines) {
      drawText(ctx, line, x + 10, ty, THEME.text);
      ty += 8;
    }
    const button = { x: x + 10, y: y + h - MIN_BUTTON - 6, w: w - 20, h: MIN_BUTTON };
    drawButton(ctx, button, { label: 'Jugar', active: true });
    ui.button({ ...button, id: 'challenges:play', onPress: () => actions.play(s) });
  }
}
