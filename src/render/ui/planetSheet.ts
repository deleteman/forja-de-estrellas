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
import { drawIcon } from './icons';
import { row, sheetFrame, SHEET } from './hud';
import { MIN_BUTTON, THEME, drawButton, type UiFrame } from './widgets';

const LINE = 7;
const BAR_W = 70;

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
  }
}

/** Las líneas de vida de la ficha: etapa (y civilización) y, si está atascada, qué le falta. */
export function lifeLines(status: LifeStatus | null): { value: string; stuck: string | null } {
  if (!status) return { value: 'no', stuck: null };
  const value = status.civName ? `${status.label} (${status.civName})` : status.label;
  if (!status.stuck) return { value, stuck: null };
  if (status.missing.length > 0) {
    const names = status.missing.map((z) => elementByZ(z)?.name.toLowerCase() ?? String(z));
    return { value, stuck: `atascada: falta ${names.join(', ')}` };
  }
  return { value, stuck: status.needsStability ? 'atascada: necesita calma' : null };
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
  actions: { onClose(): void; onName(): void },
): void {
  const textW = SHEET.w - 12;
  const lifeText = lifeLines(life);
  const stuckLines = lifeText.stuck ? wrapText(lifeText.stuck, textW).slice(0, 2) : [];
  const symbols = planet.elements.map((z) => elementByZ(z)?.symbol ?? String(z)).join(' ');
  const elementLines = wrapText(symbols || '-', textW).slice(0, 3);
  const history = planet.history.slice(-3).reverse();
  const historyLines = history.flatMap((h) =>
    wrapText(`${shortYear(h.year)}: ${historyText(h)}`, textW),
  );
  const h =
    20 +
    5 * 9 +
    stuckLines.length * LINE +
    BAR_KEYS.length * LINE +
    4 +
    (elementLines.length + 1) * LINE +
    2 +
    (historyLines.length + 1) * LINE +
    MIN_BUTTON +
    6;
  const { x, y } = sheetFrame(ctx, ui, planetName(planet), h, actions.onClose);
  const look = planetLook(planet.type);
  const { tempK, temperate } = planetClimate(planet, host, rules);

  ctx.fillStyle = look.color;
  ctx.fillRect(x, y, 3, 4 * 9 - 4);
  const tx = x + 6;
  row(ctx, tx, y, 'Tipo', look.label);
  row(ctx, tx, y + 9, 'Dist.', formatAU(planet.distance));
  row(ctx, tx, y + 18, 'Temp.', formatTemp(tempK));
  drawText(ctx, temperate ? 'templado' : '', tx + 24 + 44, y + 18, '#7aff9a');
  row(ctx, tx, y + 27, 'Lunas', String(planet.moons));
  if (planet.radioactive) drawIcon(ctx, 'radiation', SHEET.x + SHEET.w - 14, y + 26, '#ffe04a');
  row(ctx, tx, y + 36, 'Vida', lifeText.value);

  let cy = y + 5 * 9;
  for (const line of stuckLines) {
    drawText(ctx, line, x, cy, '#ffb04a');
    cy += LINE;
  }
  for (const key of BAR_KEYS) {
    const bar = barLook(key);
    drawText(ctx, bar.label, x, cy, THEME.dim);
    ctx.fillStyle = '#1a1e3a';
    ctx.fillRect(x + 40, cy, BAR_W, 5);
    ctx.fillStyle = bar.color;
    ctx.fillRect(x + 40, cy, Math.round(BAR_W * planet.bars[key]), 5);
    cy += LINE;
  }
  cy += 4;
  drawText(ctx, 'Elementos', x, cy, THEME.dim);
  cy += LINE;
  for (const line of elementLines) {
    drawText(ctx, line, x, cy, THEME.text);
    cy += LINE;
  }
  cy += 2;
  drawText(ctx, 'Historia', x, cy, THEME.dim);
  cy += LINE;
  for (const line of historyLines) {
    drawText(ctx, line, x, cy, THEME.text);
    cy += LINE;
  }

  const btn = { x: SHEET.x + 6, y: cy + 2, w: 64, h: MIN_BUTTON };
  drawButton(ctx, btn, { icon: 'name', label: 'Nombrar' });
  ui.button({ ...btn, id: 'sheet:planet-name', onPress: actions.onName });
}
