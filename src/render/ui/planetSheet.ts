// Ficha de planeta: nombre, tipo, distancia, temperatura, cinco barras de composición, elementos
// presentes e historial (sección 6 del GDD).
import type { Rules } from '../../rules/config';
import { elementByZ } from '../../rules/elements';
import { BAR_KEYS } from '../../rules/planets';
import type { Body } from '../../sim/bodies';
import type { LifeStatus } from '../../sim/life';
import { planetClimate, planetName, type Planet, type PlanetHistory } from '../../sim/planets';
import { drawText, measureText, wrapText } from '../font';
import { formatAU, formatTemp, formatYear } from '../format';
import { barLook, planetLook } from '../planetLook';
import { paletteColor } from '../civLayer';
import { drawFlag } from '../flags';
import { MAP_CELL, drawPlanetMap, type MapLife } from '../planetMap';
import { drawIcon } from './icons';
import { row, sheetFrame, sheetMaxH, SHEET } from './hud';
import { THEME, fitLabel, type UiFrame } from './widgets';

const LINE = 7;
const BAR_W = 70;
/** Cada elemento es una casilla tocable de ELEM_W × ELEM_LINE píxeles. */
const ELEM_W = 12;
const ELEM_LINE = 9;
/** Segundos que se ve el nombre de un elemento tocado. */
const TIP_SECONDS = 3;

/** Una casilla de la lista de elementos (z = null: el «+N» de los que no caben). */
export interface ElementChip {
  z: number | null;
  symbol: string;
  col: number;
  row: number;
}

/**
 * Coloca los elementos en filas de casillas de ELEM_W. Si no caben en maxRows filas, la última
 * casilla dice cuántos faltan («+5»).
 */
export function elementGrid(zs: readonly number[], width: number, maxRows: number): ElementChip[] {
  const perRow = Math.max(1, Math.floor(width / ELEM_W));
  const room = perRow * Math.max(0, maxRows);
  const chips = zs.slice(0, room).map((z, i) => ({
    z: z as number | null,
    symbol: elementByZ(z)?.symbol ?? String(z),
    col: i % perRow,
    row: Math.floor(i / perRow),
  }));
  if (zs.length > room && chips.length > 0) {
    const last = chips[chips.length - 1]!;
    chips[chips.length - 1] = { ...last, z: null, symbol: `+${zs.length - room + 1}` };
  }
  return chips;
}

/** Filas que necesita la lista completa. */
export function elementRows(count: number, width: number): number {
  return Math.ceil(count / Math.max(1, Math.floor(width / ELEM_W)));
}

/** El texto del globo de un elemento: «Fe · Hierro (26)». */
export function elementTip(z: number): string {
  const el = elementByZ(z);
  return el ? `${el.symbol} · ${el.name} (${z})` : String(z);
}

/** El elemento tocado y cuándo (reloj real); se borra solo tras TIP_SECONDS. */
let tip: { planetId: number; z: number; at: number } | null = null;

/** Lo que cuenta el historial de cada resultado de choque. */
const IMPACT_TEXT: Record<string, string> = {
  moon: 'choque: gana una luna',
  merge: 'se une con otro planeta',
  water: 'le cae una bola de nieve',
  rings: 'gana anillos',
  swallow: 'se traga un planeta',
  strip: 'un golpe le arranca la roca',
  eject: 'un golpe rasante lanza fuera a otro',
  giant_merge: 'se funde con otro gigante',
};

/** Una línea del historial en palabras. */
export function historyText(h: PlanetHistory): string {
  const label = (t: unknown) => planetLook(String(t)).label.toLowerCase();
  switch (h.kind) {
    case 'born':
      return `nace: ${label(h.value)}`;
    case 'type':
      return h.from === 'snowball' ? `deshelado: ${label(h.value)}` : `pasa a ${label(h.value)}`;
    case 'comet':
      return 'le cae un cometa';
    case 'asteroid':
      return `asteroide de ${elementByZ(Number(h.value))?.name.toLowerCase() ?? h.value}`;
    case 'moon':
      return 'gana una luna';
    case 'decay':
      return 'se vuelve radiactivo';
    case 'orbit':
      return `nueva órbita: ${formatAU(Number(h.value))}`;
    case 'heat':
      return `temperatura ${Number(h.value) > 0 ? '+' : ''}${h.value}`;
    case 'life':
      return h.value === 'natural' ? 'aparece la vida' : 'le siembran vida';
    case 'extinct':
      return 'se extingue la vida';
    case 'captured':
      return `lo captura ${h.value}`;
    case 'impact':
      return IMPACT_TEXT[String(h.value)] ?? 'sufre un choque';
  }
}

/** Las líneas de vida de la ficha: etapa, civilización y, si está atascada, qué le falta. */
export function lifeLines(status: LifeStatus | null): {
  value: string;
  civ: string | null;
  stuck: string | null;
} {
  if (!status) return { value: 'no', civ: null, stuck: null };
  const base = { value: status.label, civ: status.civName };
  if (!status.stuck) return { ...base, stuck: null };
  if (status.missing.length > 0) {
    const names = status.missing.map((z) => elementByZ(z)?.name.toLowerCase() ?? String(z));
    return { ...base, stuck: `atascada: falta ${names.join(', ')}` };
  }
  return { ...base, stuck: status.needsStability ? 'atascada: necesita calma' : null };
}

/** Lo que el mini mapa necesita de la vida del planeta. */
export function mapLife(life: LifeStatus | null, rules: Rules): MapLife {
  const civFrom = rules.life.stages.findIndex((s) => s.id === rules.life.civFrom);
  if (!life) return { stage: null, stageIndex: -1, civFrom, civColor: null };
  return {
    stage: life.stage,
    stageIndex: rules.life.stages.findIndex((s) => s.id === life.stage),
    civFrom,
    civColor: life.civFlag ? paletteColor(life.civFlag.colors[0]) : null,
  };
}

/** Cuántas líneas de elementos y de historia caben, y la altura que queda. */
export interface PlanetSheetFit {
  elements: number;
  history: number;
  h: number;
}

const SECTION_GAP = 3;
/** Filas del mini mapa del planeta (cada una de MAP_CELL píxeles). */
const MAP_ROWS = 10;
const MAP_H = MAP_ROWS * MAP_CELL + SECTION_GAP;

/**
 * Reparte el alto de la ficha (hasta maxH): primero lo fijo (datos, aviso de atasco, barras);
 * luego elementos e historia, quitando historia antes que elementos si no cabe todo.
 */
export function planetSheetFit(
  rows: number,
  stuckLines: number,
  elementLines: number,
  historyLines: number,
  maxH: number,
): PlanetSheetFit {
  const fixed = 20 + rows * 9 + stuckLines * LINE + MAP_H + BAR_KEYS.length * LINE + 4;
  const section = (n: number, lineH: number) => (n > 0 ? SECTION_GAP + LINE + n * lineH : 0);
  let e = Math.min(elementLines, 3);
  let hi = historyLines;
  const total = () => fixed + section(e, ELEM_LINE) + section(hi, LINE);
  while (total() > maxH && hi > 1) hi--;
  while (total() > maxH && e > 1) e--;
  if (total() > maxH) hi = 0;
  if (total() > maxH) e = 0;
  return { elements: e, history: hi, h: total() };
}

function shortYear(year: number): string {
  return formatYear(year).replace('Año ', '');
}

export function drawPlanetSheet(
  ctx: CanvasRenderingContext2D,
  ui: UiFrame,
  planet: Planet,
  host: Body,
  rules: Rules,
  life: LifeStatus | null,
  time: number,
  actions: { onClose(): void; onName(): void; onNameCiv(): void; onSurface?(): void },
): void {
  const textW = SHEET.w - 12;
  const lifeText = lifeLines(life);
  const rows = lifeText.civ ? 6 : 5;
  const stuckLines = lifeText.stuck ? wrapText(lifeText.stuck, textW).slice(0, 2) : [];
  const elementCount = Math.max(1, elementRows(planet.elements.length, textW));
  const history = planet.history.slice(-3).reverse();
  const allHistoryLines = history.flatMap((h) =>
    wrapText(`${shortYear(h.year)}: ${historyText(h)}`, textW),
  );
  const fit = planetSheetFit(
    rows,
    stuckLines.length,
    elementCount,
    allHistoryLines.length,
    sheetMaxH(),
  );
  const chips = elementGrid(planet.elements, textW, fit.elements);
  const historyLines = allHistoryLines.slice(0, fit.history);
  const { x, y } = sheetFrame(ctx, ui, planetName(planet), fit.h, actions.onClose, {
    icon: 'name',
    id: 'sheet:planet-name',
    onPress: actions.onName,
  });
  const look = planetLook(planet.type);
  const { tempK, temperate } = planetClimate(planet, host, rules);

  ctx.fillStyle = look.color;
  ctx.fillRect(x, y, 3, 4 * 9 - 4);
  const tx = x + 6;
  row(ctx, tx, y, 'Tipo', look.label);
  row(ctx, tx, y + 9, 'Dist.', formatAU(planet.distance));
  row(ctx, tx, y + 18, 'Temp.', formatTemp(tempK));
  drawText(ctx, temperate ? 'templado' : '', tx + 24 + 44, y + 18, '#7aff9a');
  row(ctx, tx, y + 27, 'Lunas', `${planet.moons}${planet.rings ? ' + anillos' : ''}`);
  if (planet.radioactive) drawIcon(ctx, 'radiation', SHEET.x + SHEET.w - 14, y + 26, '#ffe04a');
  row(ctx, tx, y + 36, 'Vida', lifeText.value);
  if (lifeText.civ) {
    const kind = life?.civPersonality ? ` (${life.civPersonality})` : '';
    row(ctx, tx, y + 45, 'Civ.', fitLabel([`${lifeText.civ}${kind}`, lifeText.civ], SHEET.w - 50));
    if (life?.civFlag) drawFlag(ctx, life.civFlag, SHEET.x + SHEET.w - 14, y + 44);
    // Tocar la línea de la civilización la renombra.
    ui.button({
      x: SHEET.x + 2,
      y: y + 42,
      w: SHEET.w - 4,
      h: 12,
      id: 'sheet:civ-name',
      onPress: actions.onNameCiv,
    });
  }

  let cy = y + rows * 9;
  for (const line of stuckLines) {
    drawText(ctx, line, x, cy, '#ffb04a');
    cy += LINE;
  }
  const mapCols = Math.floor(textW / MAP_CELL);
  drawPlanetMap(ctx, planet, mapLife(life, rules), x, cy, mapCols, MAP_ROWS, time);
  if (actions.onSurface) drawSurfaceButton(ctx, ui, x, cy, mapCols * MAP_CELL, actions.onSurface);
  cy += MAP_H;
  for (const key of BAR_KEYS) {
    const bar = barLook(key);
    drawText(ctx, bar.label, x, cy, THEME.dim);
    ctx.fillStyle = '#1a1e3a';
    ctx.fillRect(x + 40, cy, BAR_W, 5);
    ctx.fillStyle = bar.color;
    ctx.fillRect(x + 40, cy, Math.round(BAR_W * planet.bars[key]), 5);
    cy += LINE;
  }
  if (fit.elements > 0) {
    cy += SECTION_GAP;
    drawText(ctx, 'Elementos', x, cy, THEME.dim);
    cy += LINE;
    cy = drawElements(ctx, ui, planet, chips, x, cy, time);
  }
  if (historyLines.length > 0) {
    cy += SECTION_GAP;
    drawText(ctx, 'Historia', x, cy, THEME.dim);
    cy += LINE;
    for (const line of historyLines) {
      drawText(ctx, line, x, cy, THEME.text);
      cy += LINE;
    }
  }
  drawTip(ctx, planet, chips, x, time);
}

/** El mini mapa entero es el botón Superficie, con su etiqueta en la esquina. */
function drawSurfaceButton(
  ctx: CanvasRenderingContext2D,
  ui: UiFrame,
  x: number,
  y: number,
  w: number,
  onPress: () => void,
): void {
  const label = 'Superficie';
  const lw = measureText(label) + 4;
  ctx.fillStyle = 'rgba(4, 5, 12, 0.75)';
  ctx.fillRect(x + w - lw, y, lw, 8);
  drawText(ctx, label, x + w - lw + 2, y + 1, THEME.gold);
  ui.button({ x, y: y - 4, w, h: MAP_ROWS * MAP_CELL + 8, id: 'sheet:surface', onPress });
}

/** Primera fila de la lista de elementos de la ficha dibujada (para el globo). */
let elementsTop = 0;

/** Las casillas de elementos; tocar una enseña su nombre. Devuelve la y de debajo. */
function drawElements(
  ctx: CanvasRenderingContext2D,
  ui: UiFrame,
  planet: Planet,
  chips: ElementChip[],
  x: number,
  top: number,
  time: number,
): number {
  elementsTop = top;
  if (chips.length === 0) {
    drawText(ctx, '-', x, top + 1, THEME.text);
    return top + ELEM_LINE;
  }
  const active = tip && tip.planetId === planet.id && time - tip.at < TIP_SECONDS ? tip.z : null;
  for (const c of chips) {
    const cx = x + c.col * ELEM_W;
    const cy = top + c.row * ELEM_LINE;
    if (c.z !== null && c.z === active) {
      ctx.fillStyle = '#3a3270';
      ctx.fillRect(cx - 1, cy - 1, ELEM_W - 1, ELEM_LINE - 1);
    }
    drawText(ctx, c.symbol, cx, cy + 1, c.z === null ? THEME.dim : THEME.text);
    const z = c.z;
    if (z === null) continue;
    ui.button({
      x: cx - 1,
      y: cy - 1,
      w: ELEM_W,
      h: ELEM_LINE,
      id: `sheet:element:${z}`,
      onPress: () => {
        const same = tip?.planetId === planet.id && tip.z === z && time - tip.at < TIP_SECONDS;
        tip = same ? null : { planetId: planet.id, z, at: time };
      },
    });
  }
  return top + (chips[chips.length - 1]!.row + 1) * ELEM_LINE;
}

/** El globo con el nombre del elemento tocado, encima de su casilla y dentro de la ficha. */
function drawTip(
  ctx: CanvasRenderingContext2D,
  planet: Planet,
  chips: ElementChip[],
  x: number,
  time: number,
): void {
  if (!tip || tip.planetId !== planet.id || time - tip.at >= TIP_SECONDS) return;
  const z = tip.z;
  const chip = chips.find((c) => c.z === z);
  if (!chip) return;
  const text = elementTip(z);
  const w = measureText(text) + 6;
  const h = 9;
  const cx = x + chip.col * ELEM_W;
  const bx = Math.max(SHEET.x + 2, Math.min(cx - 2, SHEET.x + SHEET.w - 2 - w));
  const by = elementsTop + chip.row * ELEM_LINE - h - 1;
  ctx.fillStyle = THEME.panelBorder;
  ctx.fillRect(bx - 1, by - 1, w + 2, h + 2);
  ctx.fillStyle = '#0a0c1c';
  ctx.fillRect(bx, by, w, h);
  drawText(ctx, text, bx + 3, by + 2, THEME.gold);
}
