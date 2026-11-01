// Ficha de planeta: nombre, tipo, distancia, temperatura, cinco barras de composición, elementos
// presentes e historial (sección 6 del GDD).
import type { Rules } from '../../rules/config';
import { elementByZ } from '../../rules/elements';
import { BAR_KEYS } from '../../rules/planets';
import type { Body } from '../../sim/bodies';
import type { LifeStatus } from '../../sim/life';
import { planetClimate, planetName, type Planet, type PlanetHistory } from '../../sim/planets';
import { drawText, wrapText } from '../font';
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

/** Lo que cuenta el historial de cada resultado de choque. */
const IMPACT_TEXT: Record<string, string> = {
  moon: 'choque: gana una luna',
  merge: 'se une con otro planeta',
  water: 'le cae una bola de nieve',
  rings: 'gana anillos',
  swallow: 'se traga un planeta',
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
  const section = (n: number) => (n > 0 ? SECTION_GAP + (n + 1) * LINE : 0);
  let e = Math.min(elementLines, 3);
  let hi = historyLines;
  const total = () => fixed + section(e) + section(hi);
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
  actions: { onClose(): void; onName(): void; onNameCiv(): void },
): void {
  const textW = SHEET.w - 12;
  const lifeText = lifeLines(life);
  const rows = lifeText.civ ? 6 : 5;
  const stuckLines = lifeText.stuck ? wrapText(lifeText.stuck, textW).slice(0, 2) : [];
  const symbols = planet.elements.map((z) => elementByZ(z)?.symbol ?? String(z)).join(' ');
  const allElementLines = wrapText(symbols || '-', textW);
  const history = planet.history.slice(-3).reverse();
  const allHistoryLines = history.flatMap((h) =>
    wrapText(`${shortYear(h.year)}: ${historyText(h)}`, textW),
  );
  const fit = planetSheetFit(
    rows,
    stuckLines.length,
    allElementLines.length,
    allHistoryLines.length,
    sheetMaxH(),
  );
  const elementLines = allElementLines.slice(0, fit.elements);
  if (allElementLines.length > fit.elements && elementLines.length > 0) {
    elementLines[elementLines.length - 1] = fitLabel(
      [`${elementLines[elementLines.length - 1]} ...`],
      textW,
    );
  }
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
  drawPlanetMap(
    ctx,
    planet,
    mapLife(life, rules),
    x,
    cy,
    Math.floor(textW / MAP_CELL),
    MAP_ROWS,
    time,
  );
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
  for (const [title, lines] of [
    ['Elementos', elementLines],
    ['Historia', historyLines],
  ] as const) {
    if (lines.length === 0) continue;
    cy += SECTION_GAP;
    drawText(ctx, title, x, cy, THEME.dim);
    cy += LINE;
    for (const line of lines) {
      drawText(ctx, line, x, cy, THEME.text);
      cy += LINE;
    }
  }
}
