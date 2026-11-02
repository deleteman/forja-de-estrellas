// La pestaña «Historia» de la ficha de planeta: todo lo que le ha pasado, lo más reciente
// primero, en páginas que caben en la ficha. Solo dibuja.
import { elementByZ } from '../../rules/elements';
import type { PlanetHistory } from '../../sim/planets';
import { drawText, measureText, wrapText } from '../font';
import { formatAU, formatYear } from '../format';
import { planetLook } from '../planetLook';
import { THEME, drawButton, type UiFrame } from './widgets';

/** Alto de cada línea de la historia. */
export const HISTORY_LINE = 7;
/** Alto de la fila de páginas (‹ 1/3 ›) al pie de la pestaña. */
export const PAGER_H = 12;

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

/** Una línea ya partida: el año (solo en la primera de cada entrada) y el texto. */
export interface HistoryLine {
  year: string | null;
  text: string;
}

/** Sangría de las líneas que siguen a la primera de una entrada. */
const INDENT = 6;

/**
 * Parte el historial (lo más reciente primero) en páginas de `perPage` líneas. Una entrada no se
 * corta entre dos páginas si cabe entera en una. Siempre hay al menos una página.
 */
export function historyPages(
  history: readonly PlanetHistory[],
  width: number,
  perPage: number,
): HistoryLine[][] {
  const per = Math.max(1, perPage);
  const pages: HistoryLine[][] = [[]];
  for (const h of [...history].reverse()) {
    const year = formatYear(h.year).replace('Año ', '');
    const [first = '', ...rest] = wrapText(`${year}: ${historyText(h)}`, width);
    const lines: HistoryLine[] = [
      { year, text: first.slice(year.length + 1).trimStart() },
      ...wrapText(rest.join(' '), width - INDENT).map((text) => ({ year: null, text })),
    ];
    let page = pages[pages.length - 1]!;
    if (page.length > 0 && page.length + lines.length > per && lines.length <= per) {
      page = [];
      pages.push(page);
    }
    for (const line of lines) {
      if (page.length >= per) {
        page = [];
        pages.push(page);
      }
      page.push(line);
    }
  }
  return pages;
}

/** Lo que se ve de la pestaña: página elegida (se recoloca si el historial encoge). */
export interface HistoryView {
  page: number;
}

/**
 * Dibuja la página de historia en (x, y) con `h` píxeles de alto y, si hace falta, las flechas
 * para pasar de página al pie.
 */
export function drawPlanetHistory(
  ctx: CanvasRenderingContext2D,
  ui: UiFrame,
  history: readonly PlanetHistory[],
  view: HistoryView,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  if (history.length === 0) {
    drawText(ctx, 'Todavía no le ha pasado nada', x, y + 2, THEME.dim);
    return;
  }
  const all = historyPages(history, w, Math.floor(h / HISTORY_LINE));
  const paged = all.length > 1;
  const pages = paged ? historyPages(history, w, Math.floor((h - PAGER_H) / HISTORY_LINE)) : all;
  view.page = Math.min(Math.max(0, view.page), pages.length - 1);
  let cy = y;
  for (const line of pages[view.page]!) {
    if (line.year !== null) {
      drawText(ctx, `${line.year}:`, x, cy, THEME.dim);
      drawText(ctx, line.text, x + measureText(`${line.year}: `) + 1, cy, THEME.text);
    } else {
      drawText(ctx, line.text, x + INDENT, cy, THEME.text);
    }
    cy += HISTORY_LINE;
  }
  if (!paged) return;
  const py = y + h - PAGER_H + 1;
  const bw = 24;
  const prev = { x, y: py, w: bw, h: PAGER_H - 1 };
  const next = { x: x + w - bw, y: py, w: bw, h: PAGER_H - 1 };
  drawButton(ctx, prev, { label: '<', disabled: view.page === 0 });
  drawButton(ctx, next, { label: '>', disabled: view.page === pages.length - 1 });
  drawText(ctx, `${view.page + 1}/${pages.length}`, x + w / 2, py + 3, THEME.text, 1, 'center');
  // Zona de toque más alta que el botón dibujado, sin salirse de la ficha por arriba.
  const hit = (r: typeof prev) => ({ ...r, y: r.y - 6, h: r.h + 8 });
  ui.button({
    ...hit(prev),
    id: 'sheet:history:prev',
    onPress: () => (view.page = Math.max(0, view.page - 1)),
  });
  ui.button({
    ...hit(next),
    id: 'sheet:history:next',
    onPress: () => (view.page = Math.min(pages.length - 1, view.page + 1)),
  });
}
