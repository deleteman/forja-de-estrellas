// Interfaz fija: tiempo arriba a la izquierda, barra de poderes abajo, botones laterales y
// ficha a la derecha, FPS y versión bajo los botones laterales.
import type { Rules } from '../../rules/config';
import {
  bodyMetallicity,
  displayName,
  isRemnant,
  lifeInfo,
  type Body,
  type LifeInfo,
} from '../../sim/bodies';
import { metallicity, type GasGrid } from '../../sim/gas';
import type { TimeControl } from '../../sim/time';
import type { Power } from '../../input/powers/types';
import type { CategoryInfo } from '../../input/powers/registry';
import { drawText, wrapText } from '../font';
import { formatAge, formatMass, formatPercent, formatSpeed, formatYear } from '../format';
import { VIEW_H, VIEW_W } from '../screen';
import { phaseLabel, starLook } from '../starLayer';
import { drawIcon } from './icons';
import { MIN_BUTTON, THEME, drawButton, drawPanel, type UiFrame } from './widgets';

const GAP = 1;

export function drawTimeBar(
  ctx: CanvasRenderingContext2D,
  ui: UiFrame,
  time: TimeControl,
  year: number,
  realYearsPerSecond: number,
): void {
  const size = MIN_BUTTON;
  let x = 2;
  const y = 2;
  const pauseRect = { x, y, w: size, h: size };
  drawButton(ctx, pauseRect, { icon: time.paused ? 'play' : 'pause', active: time.paused });
  ui.button({ ...pauseRect, id: 'time:pause', onPress: () => time.togglePause() });
  x += size + GAP;

  time.speeds.forEach((speed, i) => {
    const w = speed >= 1000 ? 30 : size;
    const r = { x, y, w, h: size };
    drawButton(ctx, r, { label: `×${speed}`, active: !time.paused && time.speedIndex === i });
    ui.button({ ...r, id: `time:${i}`, onPress: () => time.setSpeed(i) });
    x += w + GAP;
  });

  const textY = y + size + 4;
  drawText(ctx, formatYear(year), 4, textY, THEME.text);
  // Si el móvil no llega a la velocidad pedida, se enseña la real.
  const wanted = time.speed * time.baseYearsPerSecond;
  if (!time.paused && realYearsPerSecond > 0 && realYearsPerSecond < wanted * 0.9) {
    drawText(
      ctx,
      `Real ${formatSpeed(realYearsPerSecond, time.baseYearsPerSecond)}`,
      4,
      textY + 8,
      THEME.warn,
    );
  }
}

export interface PowerBarState {
  categories: readonly CategoryInfo[];
  activeCategory: string;
  powers: readonly Power[];
  activeId: string;
  brushSize: number;
  brushSizes: number;
  isLocked(p: Power): boolean;
  onSelect(p: Power): void;
  onCategory(id: string): void;
}

export const POWER_BUTTON_W = 40;

/** Barra inferior: pestañas por categoría a la izquierda y los poderes de la pestaña elegida. */
export function drawPowerBar(ctx: CanvasRenderingContext2D, ui: UiFrame, s: PowerBarState): void {
  const h = MIN_BUTTON;
  const w = POWER_BUTTON_W;
  const y = VIEW_H - h - 2;
  let x = 2;
  for (const cat of s.categories) {
    const r = { x, y, w: MIN_BUTTON, h };
    drawButton(ctx, r, { icon: cat.icon, active: cat.id === s.activeCategory });
    ui.button({ ...r, id: `cat:${cat.id}`, onPress: () => s.onCategory(cat.id) });
    x += MIN_BUTTON + GAP;
  }
  x += 4;
  for (const p of s.powers) {
    const r = { x, y, w, h };
    const locked = s.isLocked(p);
    const active = p.id === s.activeId;
    drawButton(ctx, r, {
      icon: locked ? 'lock' : p.icon,
      label: p.label,
      active,
      disabled: locked,
    });
    if (p.id === 'brush' || p.id === 'eraser') {
      // Puntitos con el tamaño del pincel (compartido por Pincel y Borrar).
      for (let i = 0; i < s.brushSizes; i++) {
        ctx.fillStyle = i <= s.brushSize ? (active ? THEME.gold : THEME.text) : THEME.dim;
        ctx.fillRect(r.x + r.w - 5, r.y + 4 + i * 3, 2, 2);
      }
    }
    ui.button({ ...r, id: `power:${p.id}`, onPress: () => s.onSelect(p) });
    x += w + GAP;
  }
}

/** Botones del lateral derecho: tabla periódica y logros (las leyes llegan en la fase 5). */
export function drawSideButtons(
  ctx: CanvasRenderingContext2D,
  ui: UiFrame,
  actions: { table(): void; achievements(): void; newGame(): void },
): void {
  const x = VIEW_W - MIN_BUTTON - 2;
  const buttons: Array<[string, string, () => void]> = [
    ['table', 'side:table', actions.table],
    ['medal', 'side:achievements', actions.achievements],
    ['new', 'side:new', actions.newGame],
  ];
  buttons.forEach(([icon, id, onPress], i) => {
    const r = { x, y: 46 + i * (MIN_BUTTON + 2), w: MIN_BUTTON, h: MIN_BUTTON };
    drawButton(ctx, r, { icon });
    ui.button({ ...r, id, onPress });
  });
}

export const SHEET = { x: VIEW_W - MIN_BUTTON - 4 - 144, y: 46, w: 142 };

export function sheetFrame(
  ctx: CanvasRenderingContext2D,
  ui: UiFrame,
  title: string,
  h: number,
  onClose: () => void,
): { x: number; y: number } {
  const r = { ...SHEET, h };
  drawPanel(ctx, r);
  ui.panel(r);
  drawText(ctx, title, r.x + 6, r.y + 6, THEME.gold);
  const close = { x: r.x + r.w - MIN_BUTTON, y: r.y, w: MIN_BUTTON, h: 20 };
  drawIcon(ctx, 'close', close.x + 12, close.y + 6, THEME.text);
  ui.button({ ...close, h: MIN_BUTTON, id: 'sheet:close', onPress: onClose });
  return { x: r.x + 6, y: r.y + 20 };
}

export function row(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  label: string,
  value: string,
) {
  drawText(ctx, label, x, y, THEME.dim);
  drawText(ctx, value, x + 24, y, THEME.text);
}

/** Qué le pasa después a la estrella, en palabras: «Se hace vieja en 900 millones de años». */
export function milestoneText(info: LifeInfo): string {
  const next = info.next;
  if (!next) return '';
  const when = formatAge(next.inYears);
  switch (next.kind) {
    case 'old':
      return `Se hace vieja en ${when}`;
    case 'dies':
      return `Muere en ${when}`;
    case 'explodes':
      return `Explota en ${when}`;
    case 'collapses':
      return `Se hunde en un agujero negro en ${when}`;
    case 'fades':
      return `Se apaga en ${when}`;
    case 'never':
      return 'Vive más que el universo';
  }
}

export function drawStarSheet(
  ctx: CanvasRenderingContext2D,
  ui: UiFrame,
  body: Body,
  rules: Rules,
  actions: { onClose(): void; onName(): void; onSystem(): void },
): void {
  const life = lifeInfo(body, rules);
  const lines = wrapText(milestoneText(life), SHEET.w - 18);
  const rows = 7 + lines.length;
  const h = 20 + rows * 9 + MIN_BUTTON + 6;
  const look = starLook(body.type);
  const { x, y } = sheetFrame(ctx, ui, displayName(body), h, actions.onClose);
  ctx.fillStyle = look.color;
  ctx.fillRect(x, y, 3, 6 * 9 - 4);
  const tx = x + 6;
  const remnant = isRemnant(body) || body.phase === 'nebula';
  row(ctx, tx, y, 'Tipo', remnant ? phaseLabel(body.phase) : look.label);
  row(ctx, tx, y + 9, 'Fase', remnant ? '-' : phaseLabel(body.phase));
  row(ctx, tx, y + 18, 'Masa', formatMass(body.mass));
  row(ctx, tx, y + 27, 'Edad', formatAge(body.age));
  row(ctx, tx, y + 36, 'Metal', formatPercent(bodyMetallicity(body)));
  row(ctx, tx, y + 45, 'Gen.', String(body.generation));
  row(ctx, tx, y + 54, 'Vida', life.lifeYears === null ? '-' : formatAge(life.lifeYears));
  lines.forEach((line, i) => drawText(ctx, line, tx, y + 63 + i * 9, THEME.gold));

  const btn = { x: SHEET.x + 6, y: y + rows * 9 + 2, w: 64, h: MIN_BUTTON };
  drawButton(ctx, btn, { icon: 'name', label: 'Nombrar' });
  ui.button({ ...btn, id: 'sheet:name', onPress: actions.onName });
  const sys = { ...btn, x: btn.x + btn.w + 2 };
  drawButton(ctx, sys, { icon: 'lens', label: 'Sistema' });
  ui.button({ ...sys, id: 'sheet:system', onPress: actions.onSystem });
}

export function drawGasSheet(
  ctx: CanvasRenderingContext2D,
  ui: UiFrame,
  gas: GasGrid,
  cx: number,
  cy: number,
  rules: Rules,
  onClose: () => void,
): void {
  const i = cy * gas.cols + cx;
  const d = gas.density[i] ?? 0;
  const h = 20 + 3 * 9 + 2;
  const { x, y } = sheetFrame(ctx, ui, 'Gas', h, onClose);
  row(ctx, x, y, 'Masa', d > 0 ? formatMass(d * rules.gas.gasToSolar) : 'vacío');
  row(ctx, x, y + 9, 'Metal', formatPercent(metallicity(gas, i)));
  row(ctx, x, y + 18, 'Celda', `${cx}, ${cy}`);
}

export function drawDebug(ctx: CanvasRenderingContext2D, version: string, fps: number): void {
  const y = 46 + 3 * (MIN_BUTTON + 2) + 2;
  drawText(ctx, `${Math.round(fps)} FPS`, VIEW_W - 3, y, THEME.dim, 1, 'right');
  drawText(ctx, `v${version}`, VIEW_W - 3, y + 8, THEME.dim, 1, 'right');
}
