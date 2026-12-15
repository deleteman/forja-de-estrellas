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
import { drawText, measureText, wrapText } from '../font';
import { formatAge, formatMass, formatPercent, formatSpeed } from '../format';
import { VIEW_H, VIEW_W } from '../screen';
import { phaseLabel, starLook } from '../starLayer';
import { drawIcon } from './icons';
import { CLOSE_CLOCK_LABEL, clockDateText, closeSpeedText } from './clockText';
import {
  MIN_BUTTON,
  THEME,
  drawButton,
  PLATE_PAD,
  drawPanel,
  drawPlatedText,
  fitLabel,
  type Rect,
  type UiFrame,
} from './widgets';

const GAP = 1;

/** Un botón de velocidad de la barra de tiempo. */
export interface TimeButton {
  id: string;
  label: string;
  w: number;
  active: boolean;
  press(): void;
}

/**
 * Las velocidades del reloj que manda: ×1..×1000 del cósmico o Día, Mes y Año del cercano (con sus
 * propios ids, `time:close:<i>`, para no pisar la velocidad cósmica guardada).
 */
export function timeButtons(time: TimeControl): TimeButton[] {
  const size = MIN_BUTTON;
  if (time.close) {
    return time.closeSpeeds.map((s, i) => ({
      id: `time:close:${i}`,
      label: s.label,
      w: Math.max(size, measureText(s.label) + 8),
      active: !time.paused && time.closeSpeedIndex === i,
      press: () => time.setCloseSpeed(i),
    }));
  }
  return time.speeds.map((speed, i) => ({
    id: `time:${i}`,
    label: `×${speed}`,
    w: speed >= 1000 ? 30 : size,
    active: !time.paused && time.speedIndex === i,
    press: () => time.setSpeed(i),
  }));
}

/** Distancia entre las líneas de la barra de tiempo: la altura de una placa. */
export const TIME_LINE = 5 + 2 * PLATE_PAD;

/** Arriba de la barra de tiempo y de la fecha (debajo de los botones). */
const TIME_BAR_Y = 2;
const TIME_TEXT_GAP = 4;

/**
 * Donde acaba la barra de tiempo con sus dos líneas de texto (fecha y reloj o velocidad real).
 * Se reservan siempre las dos para que lo de debajo no salte al salir la segunda.
 */
export function timeBarBottom(): number {
  return TIME_BAR_Y + MIN_BUTTON + TIME_TEXT_GAP + 2 * TIME_LINE - PLATE_PAD;
}

/** Hueco entre la barra de tiempo y lo que va debajo, más lo que su fondo sobresale por arriba. */
const BELOW_GAP = 3;
export const BELOW_PAD = 2;

/**
 * Primera línea de texto de lo que va a la izquierda bajo la barra de tiempo (datos del planeta en
 * la superficie, de la estrella en la vista de sistema): nunca encima de la fecha ni del reloj.
 */
export function belowTimeBar(): number {
  return timeBarBottom() + BELOW_GAP + BELOW_PAD;
}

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
  const y = TIME_BAR_Y;
  const pauseRect = { x, y, w: size, h: size };
  drawButton(ctx, pauseRect, { icon: time.paused ? 'play' : 'pause', active: time.paused });
  ui.button({ ...pauseRect, id: 'time:pause', onPress: () => time.togglePause() });
  x += size + GAP;

  for (const b of timeButtons(time)) {
    const r = { x, y, w: b.w, h: size };
    drawButton(ctx, r, { label: b.label, active: b.active });
    ui.button({ ...r, id: b.id, onPress: b.press });
    x += b.w + GAP;
  }
  if (grid) {
    const r = { x: x + 4, y, w: size, h: size };
    drawButton(ctx, r, { icon: 'grid', active: grid.on });
    ui.button({ ...r, id: 'time:grid', onPress: grid.toggle });
  }

  // Fecha y línea de debajo sobre placas oscuras que se tocan sin pisarse: se leen con
  // cualquier cosa detrás.
  const textY = y + size + TIME_TEXT_GAP;
  const nextY = textY + TIME_LINE;
  drawPlatedText(ctx, clockDateText(time, year), 4, textY, THEME.text);
  if (time.close) {
    // Se ve qué reloj manda y cuánto corre.
    const speed = closeSpeedText(time.closeDaysPerSecond, time.daysPerYear);
    drawPlatedText(ctx, `${CLOSE_CLOCK_LABEL} · ${speed}`, 4, nextY, THEME.warn);
    return;
  }
  // Si el móvil no llega a la velocidad pedida, se enseña la real.
  const wanted = time.speed * time.baseYearsPerSecond;
  if (!time.paused && realYearsPerSecond > 0 && realYearsPerSecond < wanted * 0.9) {
    const real = `Real ${formatSpeed(realYearsPerSecond, time.baseYearsPerSecond)}`;
    drawPlatedText(ctx, real, 4, nextY, THEME.warn);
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
  /** Lo último tocado (`power:<id>` o `cat:<id>`) y cuándo, para enseñar su nombre un rato. */
  tip?: { id: string; at: number } | null;
  /** Segundos de reloj real ahora (para el nombre que se apaga). */
  now?: number;
}

/**
 * Lado de los botones de la barra de poderes y de sus pestañas: solo icono (el nombre sale al
 * tocar, TIP_SECONDS). Más pequeños que MIN_BUTTON (unos 7 mm en un móvil): van juntos en una barra
 * fija y así caben más.
 */
export const BAR_BUTTON = 26;
/** Segundos que se ve el nombre de un poder o de una pestaña tras tocarlo. */
export const TIP_SECONDS = 2;

/** Altura de la barra de abajo desde el borde (lo que se coloca encima la deja libre). */
export function barTop(h = VIEW_H): number {
  return h - BAR_BUTTON - 2;
}

/** Dónde va cada botón de poder de la barra (y la flecha de página, si hace falta). */
export interface PowerBarLayout {
  /** Índices (en la lista de la pestaña) de los poderes visibles y su rectángulo. */
  slots: Array<{ index: number; rect: Rect }>;
  /** Flecha para pasar de página (null si caben todos). */
  pager: Rect | null;
  pages: number;
}

/**
 * Reparte `count` poderes en el hueco que queda a la derecha de las pestañas: botones de
 * BAR_BUTTON; si no caben, se enseñan por páginas con una flecha al final.
 */
export function powerBarLayout(count: number, categories: number, page: number): PowerBarLayout {
  const h = BAR_BUTTON;
  const y = barTop();
  const start = 2 + categories * (BAR_BUTTON + GAP) + 4;
  const avail = VIEW_W - 2 - start + GAP;
  const fit = Math.max(1, Math.floor(avail / (BAR_BUTTON + GAP)));
  const paged = count > fit;
  const perPage = paged ? Math.max(1, fit - 1) : Math.max(count, 1);
  const w = BAR_BUTTON;
  const pages = Math.max(1, Math.ceil(count / perPage));
  const current = ((page % pages) + pages) % pages;
  const slots: PowerBarLayout['slots'] = [];
  for (let i = current * perPage; i < Math.min(count, (current + 1) * perPage); i++) {
    const k = i - current * perPage;
    slots.push({ index: i, rect: { x: start + k * (w + GAP), y, w, h } });
  }
  const pager = paged ? { x: start + perPage * (w + GAP), y, w: BAR_BUTTON, h } : null;
  return { slots, pager, pages };
}

/** Barra inferior: pestañas por categoría a la izquierda y los poderes de la pestaña elegida. */
export function drawPowerBar(ctx: CanvasRenderingContext2D, ui: UiFrame, s: PowerBarState): void {
  const h = BAR_BUTTON;
  const y = barTop();
  /** Dónde quedó cada botón y su nombre (para el globo del nombre). */
  const named = new Map<string, { r: Rect; text: string }>();
  let x = 2;
  for (const cat of s.categories) {
    const r = { x, y, w: BAR_BUTTON, h };
    drawButton(ctx, r, { icon: cat.icon, active: cat.id === s.activeCategory });
    ui.button({ ...r, id: `cat:${cat.id}`, onPress: () => s.onCategory(cat.id) });
    named.set(`cat:${cat.id}`, { r, text: cat.label });
    x += BAR_BUTTON + GAP;
  }
  const layout = powerBarLayout(s.powers.length, s.categories.length, s.page);
  if (layout.pager) {
    const r = layout.pager;
    drawButton(ctx, r, { icon: 'next' });
    ui.button({ ...r, id: 'power:page', onPress: () => s.onPage((s.page + 1) % layout.pages) });
  }
  for (const { index, rect: r } of layout.slots) {
    const p = s.powers[index]!;
    const locked = s.isLocked(p);
    const active = p.id === s.activeId;
    drawButton(ctx, r, { icon: locked ? 'lock' : p.icon, active, disabled: locked });
    if (p.id === 'brush' || p.id === 'eraser') {
      // Puntitos con el tamaño del pincel (compartido por Pincel y Borrar).
      for (let i = 0; i < s.brushSizes; i++) {
        ctx.fillStyle = i <= s.brushSize ? (active ? THEME.gold : THEME.text) : THEME.dim;
        ctx.fillRect(r.x + r.w - 4, r.y + 3 + i * 3, 2, 2);
      }
    }
    ui.button({ ...r, id: `power:${p.id}`, onPress: () => s.onSelect(p) });
    named.set(`power:${p.id}`, { r, text: p.label });
  }
  const tip = s.tip;
  const age = tip && s.now !== undefined ? s.now - tip.at : Infinity;
  const shown = tip ? named.get(tip.id) : undefined;
  if (shown && age >= 0 && age < TIP_SECONDS) drawBarTip(ctx, shown.r, shown.text, age);
}

/**
 * El nombre de un botón de la barra, encima de él, durante TIP_SECONDS (se apaga al final). No
 * se sale de la pantalla.
 */
export function barTipRect(r: Rect, text: string): Rect {
  const w = measureText(text) + 8;
  const h = 11;
  const x = Math.max(2, Math.min(VIEW_W - w - 2, Math.round(r.x + r.w / 2 - w / 2)));
  return { x, y: r.y - h - 2, w, h };
}

export function drawBarTip(
  ctx: CanvasRenderingContext2D,
  r: Rect,
  text: string,
  age: number,
): void {
  const t = barTipRect(r, text);
  const fade = Math.min(1, (TIP_SECONDS - age) / 0.4);
  ctx.globalAlpha = fade;
  drawPanel(ctx, t);
  drawText(ctx, text, t.x + t.w / 2, t.y + 3, THEME.gold, 1, 'center');
  ctx.globalAlpha = 1;
}

/** Cuántos botones hay en el lateral derecho (el FPS va debajo). */
export const SIDE_BUTTONS = 4;

/**
 * Botones del lateral derecho: tabla periódica, logros, diario y leyes (Universo nuevo está en la
 * pantalla de leyes).
 */
/** Borde izquierdo de la columna de botones de la derecha (tabla, logros, diario, leyes). */
export function sideButtonsX(): number {
  return VIEW_W - MIN_BUTTON - 2;
}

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
  const x = sideButtonsX();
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
  return barTop() - 2 - SHEET.y - 2;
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
  /** Su galaxia (render/ui/galaxyText.ts): «enana, 12 estrellas» o «gira en Sagitario». */
  galaxy: string | readonly string[] | null = null,
): void {
  const life = lifeInfo(body, rules);
  const lines = wrapText(milestoneText(life), SHEET.w - 18);
  const seeded = body.seeded?.length ? seededText(body.seeded) : '';
  const extra = (system ? 1 : 0) + (seeded ? 1 : 0) + (galaxy ? 1 : 0);
  const rows = 7 + extra + lines.length;
  const h = 20 + rows * 9 + MIN_BUTTON + 6;
  const look = starLook(body.type);
  const { x, y } = sheetFrame(ctx, ui, displayName(body), h, actions.onClose);
  ctx.fillStyle = look.color;
  ctx.fillRect(x, y, 3, 6 * 9 - 4);
  const tx = x + 6;
  const remnant = isRemnant(body) || body.phase === 'nebula';
  const kind = body.supermassive ? 'Supermasivo' : phaseLabel(body.phase);
  row(ctx, tx, y, 'Tipo', remnant ? kind : look.label);
  row(ctx, tx, y + 9, 'Fase', remnant ? '-' : phaseLabel(body.phase));
  row(ctx, tx, y + 18, 'Masa', formatMass(body.mass));
  row(ctx, tx, y + 27, 'Edad', formatAge(body.age));
  row(ctx, tx, y + 36, 'Metal', formatPercent(bodyMetallicity(body)));
  row(ctx, tx, y + 45, 'Gen.', String(body.generation));
  row(ctx, tx, y + 54, 'Vida', life.lifeYears === null ? '-' : formatAge(life.lifeYears));
  if (system) row(ctx, tx, y + 63, 'Sist.', system);
  if (seeded) row(ctx, tx, y + 63 + (system ? 9 : 0), 'Semb.', seeded);
  if (galaxy) row(ctx, tx, y + 63 + ((system ? 1 : 0) + (seeded ? 1 : 0)) * 9, 'Gal.', galaxy);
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
