// Pantalla de logros: una pestaña por categoría, medallas conseguidas y pendientes, ocultos
// como «???» hasta conseguirlos. Al tocar un logro se abre su ficha completa.
import type { TitleBar } from '../../achievements/titles';
import type { AchievementDef, AchievementTracker, Unlock } from '../../achievements/tracker';
import { POWERS } from '../../input/powers/registry';
import { drawText, wrapText } from '../font';
import { formatYear } from '../format';
import { VIEW_H, VIEW_W } from '../screen';
import { drawIcon } from '../ui/icons';
import { drawTitleBar } from '../ui/titleBar';
import {
  MIN_BUTTON,
  THEME,
  drawButton,
  drawPanel,
  drawScreen,
  fitLabel,
  type UiFrame,
} from '../ui/widgets';

export const CATEGORY_NAMES: Record<string, string> = {
  A: 'Primeras luces',
  B: 'Forjador',
  C: 'Coleccionista',
  D: 'Arquitecto de mundos',
  E: 'Jardinero de la vida',
  F: 'Dios caótico',
  G: 'Científico loco',
  H: 'Retos y comunidad',
  I: 'Mundos vivos',
};

/** Nombres de las recompensas que no son poderes. */
const REWARD_NAMES: Record<string, string> = {
  'scenario:cementerio': 'escenario Cementerio',
  'palette:nebula': 'paleta de nebulosas extra',
  'cursor:gold': 'cursor dorado',
  'name:planets': 'poner nombre a planetas',
  'name:civs': 'poner nombre a civilizaciones',
};

export function rewardLabel(reward: string): string {
  const power = POWERS.find((p) => p.requires === reward);
  if (power) return `poder ${power.label}`;
  return REWARD_NAMES[reward] ?? reward;
}

export interface DetailSection {
  title: string;
  text: string;
}

/** Cuánto polvo da un logro sin conseguir (las leyes fáciles lo bajan). */
export function dustText(points: number): string {
  return `${points} (menos si las leyes ponen las cosas fáciles)`;
}

/** Lo que enseña la ficha de un logro. «Lo que enseña» solo aparece una vez conseguido. */
export function achievementDetail(def: AchievementDef, unlock: Unlock | undefined) {
  const secret = def.hidden && !unlock;
  const sections: DetailSection[] = [];
  if (secret) {
    sections.push({ title: '', text: 'Logro oculto. Sigue experimentando para descubrirlo.' });
  } else {
    if (def.how) sections.push({ title: 'Cómo se consigue', text: def.how });
    if (!unlock && def.hint) sections.push({ title: 'Pista', text: def.hint });
    if (unlock && def.lesson) sections.push({ title: 'Lo que enseña', text: def.lesson });
  }
  if (def.unlocks.length && !secret) {
    sections.push({ title: 'Recompensa', text: def.unlocks.map(rewardLabel).join(', ') });
  }
  if (!unlock && !secret) {
    sections.push({ title: 'Polvo de estrellas', text: dustText(def.points) });
  }
  return {
    name: secret ? '???' : def.name,
    status: unlock
      ? `Conseguido en el ${formatYear(unlock.year).toLowerCase()} · +${unlock.dust} de polvo`
      : 'Todavía no conseguido',
    sections,
  };
}

/** Botón de la tienda: entre las pestañas y el de cerrar. */
export function shopButtonRect(w = VIEW_W): { x: number; y: number; w: number; h: number } {
  return { x: w - 34 - 2 - 64, y: 2, w: 64, h: 32 };
}

/** Paso de una pestaña de categoría a la siguiente: 35 si caben, si no, lo que deje la Tienda. */
export function tabStep(w = VIEW_W): number {
  const room = shopButtonRect(w).x - 4;
  return Math.min(35, Math.floor(room / Object.keys(CATEGORY_NAMES).length));
}

/** Borde derecho de la última pestaña de categoría. */
export function tabsRight(w = VIEW_W): number {
  return 2 + Object.keys(CATEGORY_NAMES).length * tabStep(w) - 1;
}

const ROW_H = 26;
const LIST_TOP = 58;
/** La línea de aviso, entre el nombre de la categoría y la lista. */
export const NOTE_Y = 51;
/** Columna más estrecha que se admite (cabe un nombre y su pista). */
const MIN_COL_W = 160;
/** A la derecha quedan las flechas para pasar de página. */
const PAGER_W = MIN_BUTTON + 6;

/** Cómo se reparte la lista: columnas que caben en el ancho, filas en el alto, y su tamaño. */
export function achievementGrid(): { cols: number; rows: number; colW: number; perPage: number } {
  const listW = VIEW_W - 12 - PAGER_W;
  const cols = Math.max(1, Math.floor(listW / MIN_COL_W));
  const rows = Math.max(1, Math.floor((VIEW_H - LIST_TOP - 2) / ROW_H));
  return { cols, rows, colW: listW / cols, perPage: cols * rows };
}

export function achievementPages(count: number): number {
  return Math.max(1, Math.ceil(count / achievementGrid().perPage));
}

function drawMedal(ctx: CanvasRenderingContext2D, x: number, y: number, done: boolean, scale = 1) {
  // Medalla provisional: dorada si está conseguida, gris si no.
  ctx.fillStyle = done ? THEME.gold : '#2e3250';
  ctx.fillRect(x, y, 12 * scale, 12 * scale);
  ctx.fillStyle = done ? '#a07a10' : '#1a1c34';
  ctx.fillRect(x + 3 * scale, y + 3 * scale, 6 * scale, 6 * scale);
}

export class AchievementsScreen {
  open = false;
  tab = 'A';
  /** Logro cuya ficha está abierta. */
  selected: string | null = null;
  /** Página de la lista de la pestaña actual. */
  page = 0;

  draw(
    ctx: CanvasRenderingContext2D,
    ui: UiFrame,
    tracker: AchievementTracker,
    onClose: () => void,
    /** Botón de la Tienda del dios, con el polvo que queda para gastar. */
    shop?: { balance: number; open(): void },
    /** Título de ahora y lo que falta para el siguiente. */
    title?: TitleBar,
    /** Por qué no se ganan logros en este universo (un escenario), si es el caso. */
    note?: string,
  ) {
    drawScreen(ctx, ui, VIEW_W, VIEW_H);

    const tabs = Object.keys(CATEGORY_NAMES);
    const step = tabStep();
    tabs.forEach((cat, i) => {
      const r = { x: 2 + i * step, y: 2, w: step - 1, h: 32 };
      const defs = tracker.defs.filter((d) => d.category === cat);
      const done = defs.filter((d) => tracker.isUnlocked(d.id)).length;
      drawButton(ctx, r, { label: cat, active: this.tab === cat, disabled: defs.length === 0 });
      if (defs.length)
        drawText(ctx, `${done}/${defs.length}`, r.x + r.w / 2, r.y + 24, THEME.dim, 1, 'center');
      ui.button({
        ...r,
        id: `ach:tab:${cat}`,
        onPress: () => {
          this.tab = cat;
          this.selected = null;
          this.page = 0;
        },
      });
    });
    const close = { x: VIEW_W - 34, y: 2, w: 32, h: 32 };
    drawButton(ctx, close, { icon: 'close' });
    ui.button({ ...close, id: 'ach:close', onPress: onClose });
    if (shop) {
      const r = shopButtonRect();
      drawButton(ctx, r, { label: `Tienda ${shop.balance}`, short: 'Tienda', active: true });
      ui.button({ ...r, id: 'ach:shop', onPress: shop.open });
    }

    drawText(ctx, CATEGORY_NAMES[this.tab] ?? this.tab, 8, 40, THEME.gold, 2);
    if (note) drawText(ctx, note, 8, NOTE_Y, THEME.gold);
    const earned = ` · polvo ganado: ${tracker.dustEarned}`;
    if (title) drawTitleBar(ctx, title, VIEW_W - 8, 40, 'right', earned);
    else
      drawText(ctx, `Polvo ganado: ${tracker.dustEarned}`, VIEW_W - 8, 40, THEME.text, 1, 'right');

    const defs = tracker.defs.filter((d) => d.category === this.tab);
    if (defs.length === 0) {
      drawText(
        ctx,
        'Llegan en una fase próxima del juego',
        VIEW_W / 2,
        120,
        THEME.dim,
        1,
        'center',
      );
      return;
    }
    const { rows, colW, perPage } = achievementGrid();
    const pages = achievementPages(defs.length);
    this.page = Math.min(Math.max(0, this.page), pages - 1);
    this.drawPager(ctx, ui, pages);
    defs.slice(this.page * perPage, (this.page + 1) * perPage).forEach((def, i) => {
      const col = Math.floor(i / rows);
      const row = i % rows;
      const x = 6 + col * colW;
      const y = LIST_TOP + row * ROW_H;
      const unlock = tracker.unlockOf(def.id);
      const secret = def.hidden && !unlock;
      if (this.selected === def.id) {
        ctx.fillStyle = '#1c2048';
        ctx.fillRect(x - 2, y - 2, colW - 4, ROW_H - 2);
      }
      drawMedal(ctx, x, y + 1, !!unlock);
      const name = secret ? '???' : def.name + (unlock?.altered ? ' *' : '');
      drawText(ctx, fitLabel([name], colW - 44), x + 16, y + 1, unlock ? THEME.gold : THEME.text);
      drawText(ctx, `+${def.points}`, x + colW - 8, y + 1, THEME.dim, 1, 'right');
      const detail = secret ? '' : unlock ? def.lesson || def.how || '' : def.hint;
      if (detail) drawText(ctx, fitLabel([detail], colW - 24), x + 16, y + 9, THEME.dim);
      ui.button({
        x: x - 2,
        y: y - 2,
        w: colW - 4,
        h: ROW_H - 2,
        id: `ach:${def.id}`,
        onPress: () => (this.selected = def.id),
      });
    });

    const selected = defs.find((d) => d.id === this.selected);
    if (selected) this.drawDetail(ctx, ui, selected, tracker.unlockOf(selected.id));
  }

  /** Flechas a la derecha para pasar de página (desactivadas si todo cabe en una). */
  private drawPager(ctx: CanvasRenderingContext2D, ui: UiFrame, pages: number) {
    const x = VIEW_W - MIN_BUTTON - 2;
    const up = { x, y: LIST_TOP, w: MIN_BUTTON, h: MIN_BUTTON };
    const down = { x, y: LIST_TOP + MIN_BUTTON + 14, w: MIN_BUTTON, h: MIN_BUTTON };
    drawButton(ctx, up, { icon: 'up', disabled: this.page === 0 });
    drawButton(ctx, down, { icon: 'down', disabled: this.page >= pages - 1 });
    const label = `${this.page + 1}/${pages}`;
    drawText(ctx, label, x + MIN_BUTTON / 2, LIST_TOP + MIN_BUTTON + 4, THEME.text, 1, 'center');
    ui.button({ ...up, id: 'ach:up', onPress: () => (this.page = Math.max(0, this.page - 1)) });
    ui.button({
      ...down,
      id: 'ach:down',
      onPress: () => (this.page = Math.min(pages - 1, this.page + 1)),
    });
  }

  private drawDetail(
    ctx: CanvasRenderingContext2D,
    ui: UiFrame,
    def: AchievementDef,
    unlock: Unlock | undefined,
  ) {
    const info = achievementDetail(def, unlock);
    const w = 300;
    const textW = w - 20;
    const blocks = info.sections.map((s) => ({ ...s, lines: wrapText(s.text, textW) }));
    const h = Math.min(
      VIEW_H - 44,
      44 + blocks.reduce((sum, b) => sum + (b.title ? 9 : 0) + b.lines.length * 7 + 5, 0),
    );
    const x = Math.round((VIEW_W - w) / 2);
    const y = Math.max(38, Math.round((VIEW_H - h) / 2) + 10);

    // Tocar fuera de la ficha la cierra; tocar dentro no hace nada.
    ui.button({
      x: 0,
      y: 36,
      w: VIEW_W,
      h: VIEW_H - 36,
      id: 'ach:detail:out',
      onPress: () => (this.selected = null),
    });
    ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
    ctx.fillRect(0, 36, VIEW_W, VIEW_H - 36);
    ctx.fillStyle = '#0a0c1c';
    ctx.fillRect(x, y, w, h);
    drawPanel(ctx, { x, y, w, h });
    ui.button({ x, y, w, h, id: 'ach:detail', onPress: () => {} });
    const close = { x: x + w - 32, y, w: 32, h: 32 };
    drawIcon(ctx, 'close', close.x + 12, close.y + 8, THEME.text);
    ui.button({ ...close, id: 'ach:detail:close', onPress: () => (this.selected = null) });

    drawMedal(ctx, x + 10, y + 8, !!unlock, 2);
    drawText(ctx, info.name, x + 40, y + 8, unlock ? THEME.gold : THEME.text, 2);
    drawText(
      ctx,
      `${CATEGORY_NAMES[def.category] ?? def.category} · ${def.points} ${def.points === 1 ? 'punto' : 'puntos'}`,
      x + 40,
      y + 21,
      THEME.dim,
    );
    drawText(ctx, info.status, x + 40, y + 29, unlock ? THEME.gold : THEME.dim);

    let ty = y + 42;
    for (const b of blocks) {
      if (b.title) {
        drawText(ctx, b.title, x + 10, ty, THEME.dim);
        ty += 9;
      }
      for (const line of b.lines) {
        drawText(ctx, line, x + 10, ty, THEME.text);
        ty += 7;
      }
      ty += 5;
    }
  }
}
