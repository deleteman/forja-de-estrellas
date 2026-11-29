// Cambios de cada versión: un botón pequeño en la esquina del menú principal (con la versión
// que se está jugando) abre la lista, de la más nueva a la más vieja. Se arrastra con un dedo o
// se pasa de página con las flechas. Las entradas están en src/changelog.json: cada versión que
// se sube en package.json añade la suya (prueba en tests/changelog.test.ts).
import CHANGELOG from '../../changelog.json';
import { VERSION } from '../../version';
import { drawText, measureText, wrapText } from '../font';
import { VIEW_H, VIEW_W } from '../screen';
import { MIN_BUTTON, THEME, drawButton, type Rect, type UiFrame } from '../ui/widgets';

export interface ChangelogEntry {
  version: string;
  date: string;
  changes: string[];
}

export const CHANGELOG_ENTRIES: readonly ChangelogEntry[] = CHANGELOG;

export interface ChangelogLine {
  text: string;
  /** Cabecera de versión (la que se juega va en dorado) o un cambio. */
  kind: 'version' | 'current' | 'change';
  /** Sangría en píxeles. */
  indent: number;
}

export const LINE_H = 9;
const VERSION_GAP = 4;
const SIDE = 12;
const CORNER_PAD = 4;
const BULLET = '- ';

/** Texto del botón de la esquina: la versión que se juega. */
export function cornerLabel(version = VERSION): string {
  return `v${version}`;
}

/** El botón pequeño de la esquina de arriba a la derecha, fuera del título y de la columna. */
export function changelogButton(w = VIEW_W, version = VERSION): Rect {
  const bw = measureText(cornerLabel(version)) + 10;
  return { x: w - bw - CORNER_PAD, y: CORNER_PAD, w: bw, h: MIN_BUTTON };
}

/** Las líneas de la lista ya partidas a `maxW` píxeles. */
export function changelogLines(
  entries: readonly ChangelogEntry[],
  maxW: number,
  current = VERSION,
): ChangelogLine[] {
  const out: ChangelogLine[] = [];
  const indent = measureText(BULLET);
  for (const e of entries) {
    const kind = e.version === current ? 'current' : 'version';
    const tag = kind === 'current' ? '  (la que juegas)' : '';
    out.push({ text: `v${e.version}  ${e.date}${tag}`, kind, indent: 0 });
    for (const c of e.changes) {
      wrapText(c, maxW - indent).forEach((t, i) =>
        out.push({ text: i === 0 ? BULLET + t : t, kind: 'change', indent: i === 0 ? 0 : indent }),
      );
    }
  }
  return out;
}

/** Alto en píxeles de las líneas (cada cabecera de versión deja un hueco antes, salvo la primera). */
export function linesHeight(lines: readonly ChangelogLine[]): number {
  let h = 0;
  lines.forEach((l, i) => (h += LINE_H + (l.kind !== 'change' && i > 0 ? VERSION_GAP : 0)));
  return h;
}

/** El desplazamiento nunca deja la lista fuera de la vista. */
export function clampScroll(scroll: number, contentH: number, viewH: number): number {
  return Math.max(0, Math.min(scroll, Math.max(0, contentH - viewH)));
}

/** Zona de la lista, Atrás abajo y las flechas a su derecha. */
export function changelogLayout(w = VIEW_W, h = VIEW_H) {
  const backW = 120;
  const back = { x: Math.floor((w - backW) / 2), y: h - MIN_BUTTON - 6, w: backW, h: MIN_BUTTON };
  const down = { x: w - SIDE - MIN_BUTTON, y: back.y, w: MIN_BUTTON, h: MIN_BUTTON };
  const up = { ...down, x: down.x - MIN_BUTTON - 4 };
  const list = { x: SIDE, y: 40, w: w - 2 * SIDE, h: back.y - 6 - 40 };
  return { list, back, up, down };
}

export class ChangelogPage {
  scroll = 0;

  reset(): void {
    this.scroll = 0;
  }

  draw(ctx: CanvasRenderingContext2D, ui: UiFrame, back: () => void): void {
    const layout = changelogLayout();
    const { list } = layout;
    const lines = changelogLines(CHANGELOG_ENTRIES, list.w);
    const contentH = linesHeight(lines);
    const clamp = (s: number) => clampScroll(s, contentH, list.h);
    this.scroll = clamp(this.scroll);
    drawText(ctx, 'Cambios de cada versión', VIEW_W / 2, 30, THEME.dim, 1, 'center');
    ui.panel({ ...list, onPan: (_dx, dy) => (this.scroll = clamp(this.scroll - dy)) });

    let y = list.y - this.scroll;
    lines.forEach((l, i) => {
      if (l.kind !== 'change' && i > 0) y += VERSION_GAP;
      if (y >= list.y && y + LINE_H <= list.y + list.h) {
        drawText(ctx, l.text, list.x + l.indent, y, l.kind === 'change' ? THEME.text : THEME.gold);
      }
      y += LINE_H;
    });

    drawButton(ctx, layout.back, { label: 'Atrás' });
    ui.button({ ...layout.back, id: 'menu:changelog:back', onPress: back });
    const page = list.h - LINE_H;
    const canUp = this.scroll > 0;
    const canDown = this.scroll < clamp(Infinity);
    drawButton(ctx, layout.up, { label: '↑', disabled: !canUp });
    drawButton(ctx, layout.down, { label: '↓', disabled: !canDown });
    if (canUp) {
      ui.button({ ...layout.up, id: 'menu:changelog:up', onPress: () => (this.scroll = clamp(this.scroll - page)) });
    }
    if (canDown) {
      ui.button({ ...layout.down, id: 'menu:changelog:down', onPress: () => (this.scroll = clamp(this.scroll + page)) });
    }
  }
}
