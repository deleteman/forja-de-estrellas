// Pantalla del diario del dios: la crónica de la partida, de lo más nuevo a lo más viejo, con
// pestañas por tipo (estrellas, elementos, mundos, vida, guerras). Tocar una entrada lleva la
// cámara al sitio donde pasó. La pestaña «Nombres» es el índice de lo que tiene nombre.
import type { Rules } from '../../rules/config';
import { JOURNAL, type Chronicle } from '../../journal/chronicle';
import { journalText } from '../../journal/text';
import type { NamedIndex } from '../../journal/named';
import type { SimEvent } from '../../sim/events';
import type { World } from '../../sim/state';
import { drawText } from '../font';
import { formatYear } from '../format';
import { VIEW_H, VIEW_W } from '../screen';
import { MIN_BUTTON, THEME, drawButton, drawScreen, fitLabel, type UiFrame } from '../ui/widgets';
import {
  namedRows,
  namedStatus,
  namedStuck,
  namedTarget,
  type NamedRow,
  type NamedTarget,
} from './namedList';
import { diaryTarget } from './diaryTarget';
import { findCiv } from '../../sim/civ';
import { drawPortrait } from '../portrait/portrait';

const TOP = 38;
const ROW_H = 16;
const YEAR_W = 62;
/** Id de la pestaña del índice de nombrados. */
export const NAMED_TAB = 'named';

/** Ancho de cada pestaña para que quepan todas antes del botón de cerrar. */
export function diaryTabWidth(tabs: number): number {
  return Math.min(56, Math.floor((VIEW_W - MIN_BUTTON - 6) / Math.max(1, tabs)) - 1);
}

/** Lo que el diario necesita para escribir las entradas, la pestaña de nombres y navegar. */
export interface NamedContext {
  index: NamedIndex;
  world: World;
  onTarget(t: NamedTarget): void;
}

/** Filas que caben en una página con la pantalla actual. */
export function diaryRowsPerPage(): number {
  return Math.max(1, Math.floor((VIEW_H - TOP - 4) / ROW_H));
}

export function diaryPages(count: number): number {
  return Math.max(1, Math.ceil(count / diaryRowsPerPage()));
}

/** El año corto de la columna izquierda: «12.000», «4.100 millones». */
export function shortYear(year: number): string {
  return formatYear(year).replace('Año ', '');
}

export class DiaryScreen {
  open = false;
  /** Pestaña elegida (null = todo). */
  filter: string | null = null;
  page = 0;

  draw(
    ctx: CanvasRenderingContext2D,
    ui: UiFrame,
    chronicle: Chronicle,
    rules: Rules,
    onClose: () => void,
    named: NamedContext,
  ): void {
    drawScreen(ctx, ui, VIEW_W, VIEW_H);
    const tabs: Array<{ id: string | null; label: string }> = [
      { id: null, label: 'Todo' },
      ...JOURNAL.categories,
      { id: NAMED_TAB, label: 'Nombres' },
    ];
    const tabW = diaryTabWidth(tabs.length);
    tabs.forEach((t, i) => {
      const r = { x: 2 + i * (tabW + 1), y: 2, w: tabW, h: 30 };
      drawButton(ctx, r, { label: fitLabel([t.label], tabW - 4), active: this.filter === t.id });
      ui.button({
        ...r,
        id: `diary:tab:${t.id ?? 'all'}`,
        onPress: () => {
          this.filter = t.id;
          this.page = 0;
        },
      });
    });
    const close = { x: VIEW_W - 34, y: 2, w: MIN_BUTTON, h: MIN_BUTTON };
    drawButton(ctx, close, { icon: 'close' });
    ui.button({ ...close, id: 'diary:close', onPress: onClose });

    const showNamed = this.filter === NAMED_TAB;
    const entries = showNamed ? [] : chronicle.entries(this.filter);
    const rows = showNamed ? namedRows(named.index.entries()) : [];
    const count = showNamed ? rows.length : entries.length;
    const perPage = diaryRowsPerPage();
    const pages = diaryPages(count);
    this.page = Math.min(Math.max(0, this.page), pages - 1);
    if (count === 0) {
      const empty = showNamed
        ? 'Pon nombre a una estrella o a un planeta'
        : 'Todavía no ha pasado nada aquí';
      drawText(ctx, empty, VIEW_W / 2, 120, THEME.dim, 1, 'center');
      return;
    }

    // Páginas: botones a la derecha de la lista.
    const pagerX = VIEW_W - MIN_BUTTON - 2;
    const up = { x: pagerX, y: TOP, w: MIN_BUTTON, h: MIN_BUTTON };
    const down = { x: pagerX, y: TOP + MIN_BUTTON + 14, w: MIN_BUTTON, h: MIN_BUTTON };
    drawButton(ctx, up, { icon: 'up', disabled: this.page === 0 });
    drawButton(ctx, down, { icon: 'down', disabled: this.page === pages - 1 });
    drawText(
      ctx,
      `${this.page + 1}/${pages}`,
      pagerX + MIN_BUTTON / 2,
      TOP + MIN_BUTTON + 4,
      THEME.text,
      1,
      'center',
    );
    ui.button({ ...up, id: 'diary:up', onPress: () => (this.page = Math.max(0, this.page - 1)) });
    ui.button({
      ...down,
      id: 'diary:down',
      onPress: () => (this.page = Math.min(pages - 1, this.page + 1)),
    });

    const listW = pagerX - 8;
    if (showNamed) {
      rows.slice(this.page * perPage, (this.page + 1) * perPage).forEach((row, i) => {
        this.drawNamedRow(ctx, ui, row, rules, named, TOP + i * ROW_H, listW, i);
      });
      return;
    }
    entries.slice(this.page * perPage, (this.page + 1) * perPage).forEach((e, i) => {
      const y = TOP + i * ROW_H;
      this.drawRow(ctx, ui, e, rules, y, listW, i, named);
    });
  }

  private drawNamedRow(
    ctx: CanvasRenderingContext2D,
    ui: UiFrame,
    row: NamedRow,
    rules: Rules,
    named: NamedContext,
    y: number,
    listW: number,
    i: number,
  ): void {
    if ('header' in row) {
      drawText(ctx, row.header, 8, y + 6, THEME.gold);
      return;
    }
    const e = row.entry;
    if (i % 2 === 0) {
      ctx.fillStyle = '#0e1128';
      ctx.fillRect(4, y, listW, ROW_H - 1);
    }
    const alive = e.gone === null;
    const nameW = Math.min(110, Math.floor(listW * 0.4));
    // Las civilizaciones que siguen vivas llevan su retrato pequeño delante del nombre.
    const civ = e.kind === 'civ' && alive ? findCiv(named.world, e.id) : undefined;
    if (civ) drawPortrait(ctx, civ, 5, y, true);
    const nx = civ ? 24 : 14;
    drawText(
      ctx,
      fitLabel([e.name], nameW - 6 - (nx - 14)),
      nx,
      y + 5,
      alive ? THEME.text : THEME.dim,
    );
    const status = alive
      ? namedStatus(named.world, rules, e)
      : `desapareció: ${shortYear(e.gone!)}`;
    const target = alive ? namedTarget(named.world, e) : null;
    // Una civilización atascada se ve en el color de aviso.
    const stuck = alive && namedStuck(named.world, e) !== null;
    drawText(
      ctx,
      fitLabel([status], listW - nameW - (target ? 22 : 12)),
      14 + nameW,
      y + 5,
      stuck ? THEME.warn : THEME.dim,
    );
    if (!target) return;
    drawText(ctx, '>', listW, y + 5, THEME.gold, 1, 'right');
    ui.button({
      x: 4,
      y,
      w: listW,
      h: ROW_H - 1,
      id: `diary:named:${i}`,
      onPress: () => named.onTarget(target),
    });
  }

  private drawRow(
    ctx: CanvasRenderingContext2D,
    ui: UiFrame,
    e: SimEvent,
    rules: Rules,
    y: number,
    listW: number,
    i: number,
    nav: NamedContext,
  ): void {
    if (i % 2 === 0) {
      ctx.fillStyle = '#0e1128';
      ctx.fillRect(4, y, listW, ROW_H - 1);
    }
    const textX = 8 + YEAR_W;
    const target = diaryTarget(nav.world, e);
    drawText(ctx, fitLabel([shortYear(e.year)], YEAR_W - 4), 8, y + 5, THEME.dim);
    const text = fitLabel([journalText(e, rules, nav.world)], listW - YEAR_W - (target ? 12 : 4));
    drawText(ctx, text, textX, y + 5, THEME.text);
    if (!target) return;
    drawText(ctx, '>', listW, y + 5, THEME.gold, 1, 'right');
    ui.button({
      x: 4,
      y,
      w: listW,
      h: ROW_H - 1,
      id: `diary:row:${i}`,
      onPress: () => nav.onTarget(target),
    });
  }
}
