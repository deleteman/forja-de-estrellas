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
import { elementByZ } from '../../rules/elements';
import { cellKey, densityAt, metallicity, type GasGrid } from '../../sim/gas';
import type { TimeControl } from '../../sim/time';
import type { Power } from '../../input/powers/types';
import type { CategoryInfo } from '../../input/powers/registry';
import { drawText, wrapText } from '../font';
import { formatAge, formatMass, formatPercent, formatSpeed, formatYear } from '../format';
import { VIEW_H, VIEW_W } from '../screen';
import { phaseLabel, starLook } from '../starLayer';
import { drawIcon } from './icons';
import {
  MIN_BUTTON,
  THEME,
  drawButton,
  drawPanel,
  fitLabel,
  type Rect,
  type UiFrame,
} from './widgets';

const GAP = 1;

export function drawTimeBar(
  ctx: CanvasRenderingContext2D,
  ui: UiFrame,
  time: TimeControl,
  year: number,
  realYearsPerSecond: number,
  /** Botón del modo grilla, tras las velocidades (solo en el mapa general). */
  grid?: { on: boolean; toggle(): void },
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
  if (grid) {
    const r = { x: x + 4, y, w: size, h: size };
    drawButton(ctx, r, { icon: 'grid', active: grid.on });
    ui.button({ ...r, id: 'time:grid', onPress: grid.toggle });
  }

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
  /** Página de poderes de la pestaña (si no caben todos). */
  page: number;
  onPage(page: number): void;
}

export const POWER_BUTTON_W = 40;

/** Dónde va cada botón de poder de la barra (y la flecha de página, si hace falta). */
export interface PowerBarLayout {
  /** Índices (en la lista de la pestaña) de los poderes visibles y su rectángulo. */
  slots: Array<{ index: number; rect: Rect }>;
  /** Flecha para pasar de página (null si caben todos). */
  pager: Rect | null;
  pages: number;
}

/**
 * Reparte `count` poderes en el hueco que queda a la derecha de las pestañas: botones de 32 a 40
 * píxeles; si ni a 32 caben, se enseñan por páginas con una flecha al final.
 */
export function powerBarLayout(count: number, categories: number, page: number): PowerBarLayout {
  const h = MIN_BUTTON;
  const y = VIEW_H - h - 2;
  const start = 2 + categories * (MIN_BUTTON + GAP) + 4;
  const avail = VIEW_W - 2 - start + GAP;
  const fitAtMin = Math.max(1, Math.floor(avail / (MIN_BUTTON + GAP)));
  const paged = count > fitAtMin;
  const perPage = paged ? Math.max(1, fitAtMin - 1) : Math.max(count, 1);
  const room = paged ? avail - (MIN_BUTTON + GAP) : avail;
  const w = Math.max(MIN_BUTTON, Math.min(POWER_BUTTON_W, Math.floor(room / perPage) - GAP));
  const pages = Math.max(1, Math.ceil(count / perPage));
  const current = ((page % pages) + pages) % pages;
  const slots: PowerBarLayout['slots'] = [];
  for (let i = current * perPage; i < Math.min(count, (current + 1) * perPage); i++) {
    const k = i - current * perPage;
    slots.push({ index: i, rect: { x: start + k * (w + GAP), y, w, h } });
  }
  const pager = paged ? { x: start + perPage * (w + GAP), y, w: MIN_BUTTON, h } : null;
  return { slots, pager, pages };
}

/** Barra inferior: pestañas por categoría a la izquierda y los poderes de la pestaña elegida. */
export function drawPowerBar(ctx: CanvasRenderingContext2D, ui: UiFrame, s: PowerBarState): void {
  const h = MIN_BUTTON;
  const y = VIEW_H - h - 2;
  let x = 2;
  for (const cat of s.categories) {
    const r = { x, y, w: MIN_BUTTON, h };
    drawButton(ctx, r, { icon: cat.icon, active: cat.id === s.activeCategory });
    ui.button({ ...r, id: `cat:${cat.id}`, onPress: () => s.onCategory(cat.id) });
    x += MIN_BUTTON + GAP;
  }
  const layout = powerBarLayout(s.powers.length, s.categories.length, s.page);
  if (layout.pager) {
    const r = layout.pager;
    drawButton(ctx, r, { label: `${(s.page % layout.pages) + 1}/${layout.pages}`, icon: 'next' });
    ui.button({ ...r, id: 'power:page', onPress: () => s.onPage((s.page + 1) % layout.pages) });
  }
  for (const { index, rect: r } of layout.slots) {
    const p = s.powers[index]!;
    const locked = s.isLocked(p);
    const active = p.id === s.activeId;
    drawButton(ctx, r, {
      icon: locked ? 'lock' : p.icon,
      label: p.label,
      short: p.short,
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
  }
}

/** Cuántos botones hay en el lateral derecho (el FPS va debajo). */
export const SIDE_BUTTONS = 4;

/**
 * Botones del lateral derecho: tabla periódica, logros, diario y leyes (Universo nuevo está en la
 * pantalla de leyes).
 */
export function drawSideButtons(
  ctx: CanvasRenderingContext2D,
  ui: UiFrame,
  actions: {
    table(): void;
    achievements(): void;
    diary(): void;
    laws(): void;
    /** Menú principal: arriba del todo (solo en el mapa general). */
    menu?: () => void;
  },
): void {
  const x = VIEW_W - MIN_BUTTON - 2;
  if (actions.menu) {
    const r = { x, y: 2, w: MIN_BUTTON, h: MIN_BUTTON };
    drawButton(ctx, r, { icon: 'menu' });
    ui.button({ ...r, id: 'side:menu', onPress: actions.menu });
  }
  const buttons: Array<[string, string, () => void]> = [
    ['table', 'side:table', actions.table],
    ['medal', 'side:achievements', actions.achievements],
    ['book', 'side:diary', actions.diary],
    ['laws', 'side:laws', actions.laws],
  ];
  buttons.forEach(([icon, id, onPress], i) => {
    const r = { x, y: 46 + i * (MIN_BUTTON + 2), w: MIN_BUTTON, h: MIN_BUTTON };
    drawButton(ctx, r, { icon });
    ui.button({ ...r, id, onPress });
  });
}

/** Dónde va la ficha: pegada a los botones laterales (que siguen el borde derecho). */
export const SHEET = {
  get x(): number {
    return VIEW_W - MIN_BUTTON - 4 - 144;
  },
  y: 46,
  w: 142,
};

/** Las fichas no bajan de aquí: debajo está la barra de poderes. */
export function sheetMaxH(): number {
  return VIEW_H - MIN_BUTTON - 4 - SHEET.y - 2;
}

/** Botón de icono en la cabecera de una ficha (junto a la X). */
export interface SheetAction {
  icon: string;
  id: string;
  onPress(): void;
}

const HEADER_ICON_W = 26;

export function sheetFrame(
  ctx: CanvasRenderingContext2D,
  ui: UiFrame,
  title: string,
  h: number,
  onClose: () => void,
  extra?: SheetAction,
): { x: number; y: number } {
  const r = { ...SHEET, h: Math.min(h, sheetMaxH()) };
  drawPanel(ctx, r);
  ui.panel(r);
  const close = { x: r.x + r.w - MIN_BUTTON, y: r.y, w: MIN_BUTTON, h: 20 };
  let titleEnd = close.x;
  if (extra) {
    const b = { x: close.x - HEADER_ICON_W, y: r.y, w: HEADER_ICON_W, h: MIN_BUTTON };
    drawIcon(ctx, extra.icon, b.x + 9, b.y + 6, THEME.text);
    ui.button({ ...b, id: extra.id, onPress: extra.onPress });
    titleEnd = b.x;
  }
  drawText(ctx, fitLabel([title], titleEnd - r.x - 8), r.x + 6, r.y + 6, THEME.gold);
  drawIcon(ctx, 'close', close.x + 12, close.y + 6, THEME.text);
  ui.button({ ...close, h: MIN_BUTTON, id: 'sheet:close', onPress: onClose });
  return { x: r.x + 6, y: r.y + 20 };
}

export function row(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  label: string,
  /** El valor, o varios de más largo a más corto (sale el primero que cabe). */
  value: string | readonly string[],
) {
  drawText(ctx, label, x, y, THEME.dim);
  // El valor no pasa del borde derecho de la ficha.
  const values = typeof value === 'string' ? [value] : value;
  drawText(ctx, fitLabel(values, rowValueWidth(x)), x + 24, y, THEME.text);
}

/** Ancho que tiene el valor de una fila de ficha que empieza en `x`. */
export function rowValueWidth(x: number): number {
  return SHEET.x + SHEET.w - 6 - (x + 24);
}

/** Qué le pasa después a la estrella, en palabras: «Se hace vieja en 900 millones de años». */
export function milestoneText(info: LifeInfo, age: (years: number) => string = formatAge): string {
  const next = info.next;
  if (!next) return '';
  const when = age(next.inYears);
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

/** Lo sembrado a mano, en símbolos: «P, Fe». */
export function seededText(zs: readonly number[]): string {
  return zs.map((z) => elementByZ(z)?.symbol ?? String(z)).join(', ');
}

export function drawStarSheet(
  ctx: CanvasRenderingContext2D,
  ui: UiFrame,
  body: Body,
  rules: Rules,
  system: string | null,
  actions: { onClose(): void; onName(): void; onSystem?: () => void },
): void {
  const life = lifeInfo(body, rules);
  const lines = wrapText(milestoneText(life), SHEET.w - 18);
  const seeded = body.seeded?.length ? seededText(body.seeded) : '';
  const extra = (system ? 1 : 0) + (seeded ? 1 : 0);
  const rows = 7 + extra + lines.length;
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
  if (system) row(ctx, tx, y + 63, 'Sist.', system);
  if (seeded) row(ctx, tx, y + 63 + (system ? 9 : 0), 'Semb.', seeded);
  const textY = y + 63 + extra * 9;
  lines.forEach((line, i) => drawText(ctx, line, tx, textY + i * 9, THEME.gold));

  const btn = { x: SHEET.x + 6, y: y + rows * 9 + 2, w: 64, h: MIN_BUTTON };
  drawButton(ctx, btn, { icon: 'name', label: 'Nombrar' });
  ui.button({ ...btn, id: 'sheet:name', onPress: actions.onName });
  // Dentro de la vista de sistema no hace falta el botón para entrar en ella.
  if (!actions.onSystem) return;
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
  seeded: readonly number[] = [],
): void {
  const i = cellKey(cx, cy);
  const d = densityAt(gas, i);
  const h = 20 + (seeded.length ? 4 : 3) * 9 + 2;
  const { x, y } = sheetFrame(ctx, ui, 'Gas', h, onClose);
  row(ctx, x, y, 'Masa', d > 0 ? formatMass(d * rules.gas.gasToSolar) : 'vacío');
  row(ctx, x, y + 9, 'Metal', formatPercent(metallicity(gas, i)));
  row(ctx, x, y + 18, 'Celda', `${cx}, ${cy}`);
  if (seeded.length) row(ctx, x, y + 27, 'Semb.', seededText(seeded));
}

/** Altura de la línea de FPS (debajo, la versión), bajo los botones laterales. */
export function debugTextY(): number {
  return 46 + SIDE_BUTTONS * (MIN_BUTTON + 2) + 2;
}

/** Zona tocable del FPS y la versión (abre el panel de rendimiento en el móvil). */
export function debugRect(): Rect {
  return { x: VIEW_W - 44, y: debugTextY() - 2, w: 44, h: 18 };
}

export function drawDebug(ctx: CanvasRenderingContext2D, version: string, fps: number): void {
  const y = debugTextY();
  drawText(ctx, `${Math.round(fps)} FPS`, VIEW_W - 3, y, THEME.dim, 1, 'right');
  drawText(ctx, `v${version}`, VIEW_W - 3, y + 8, THEME.dim, 1, 'right');
}
