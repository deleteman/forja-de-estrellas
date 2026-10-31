// Pantalla de logros: una pestaña por categoría, medallas conseguidas y pendientes, ocultos
// como «???» hasta conseguirlos. Al tocar un logro se abre su ficha completa.
import type { AchievementDef, AchievementTracker, Unlock } from '../../achievements/tracker';
import { POWERS } from '../../input/powers/registry';
import { drawText, wrapText } from '../font';
import { formatYear } from '../format';
import { VIEW_H, VIEW_W } from '../screen';
import { drawIcon } from '../ui/icons';
import { THEME, drawButton, drawPanel, drawScreen, type UiFrame } from '../ui/widgets';

export const CATEGORY_NAMES: Record<string, string> = {
  A: 'Primeras luces',
  B: 'Forjador',
  C: 'Coleccionista',
  D: 'Arquitecto de mundos',
  E: 'Jardinero de la vida',
  F: 'Dios caótico',
  G: 'Científico loco',
  H: 'Retos y comunidad',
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
  return {
    name: secret ? '???' : def.name,
    status: unlock
      ? `Conseguido en el ${formatYear(unlock.year).toLowerCase()}`
      : 'Todavía no conseguido',
    sections,
  };
}

const ROWS_PER_COLUMN = 7;
const ROW_H = 26;

function fit(text: string, maxChars: number): string {
  return text.length <= maxChars ? text : `${text.slice(0, maxChars - 2)}..`;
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

  draw(
    ctx: CanvasRenderingContext2D,
    ui: UiFrame,
    tracker: AchievementTracker,
    onClose: () => void,
  ) {
    drawScreen(ctx, ui, VIEW_W, VIEW_H);

    const tabs = Object.keys(CATEGORY_NAMES);
    tabs.forEach((cat, i) => {
      const r = { x: 2 + i * 35, y: 2, w: 34, h: 32 };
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
        },
      });
    });
    const close = { x: VIEW_W - 34, y: 2, w: 32, h: 32 };
    drawButton(ctx, close, { icon: 'close' });
    ui.button({ ...close, id: 'ach:close', onPress: onClose });

    drawText(ctx, CATEGORY_NAMES[this.tab] ?? this.tab, 8, 40, THEME.gold, 2);
    drawText(ctx, `${tracker.points} puntos`, VIEW_W - 8, 40, THEME.text, 1, 'right');
    drawText(ctx, 'Toca un logro para verlo entero', VIEW_W - 8, 48, THEME.dim, 1, 'right');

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
    const colW = (VIEW_W - 12) / 2;
    defs.forEach((def, i) => {
      const col = Math.floor(i / ROWS_PER_COLUMN);
      const row = i % ROWS_PER_COLUMN;
      const x = 6 + col * colW;
      const y = 58 + row * ROW_H;
      const unlock = tracker.unlockOf(def.id);
      const secret = def.hidden && !unlock;
      if (this.selected === def.id) {
        ctx.fillStyle = '#1c2048';
        ctx.fillRect(x - 2, y - 2, colW - 4, ROW_H - 2);
      }
      drawMedal(ctx, x, y + 1, !!unlock);
      const name = secret ? '???' : def.name + (unlock?.altered ? ' *' : '');
      drawText(ctx, fit(name, 30), x + 16, y + 1, unlock ? THEME.gold : THEME.text);
      drawText(ctx, `+${def.points}`, x + colW - 8, y + 1, THEME.dim, 1, 'right');
      const detail = secret ? '' : unlock ? def.lesson || def.how || '' : def.hint;
      if (detail) drawText(ctx, fit(detail, 42), x + 16, y + 9, THEME.dim);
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
