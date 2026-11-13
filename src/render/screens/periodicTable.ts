// Pantalla de la tabla periódica: 118 casillas con el color de su familia, encendidas o apagadas,
// porcentaje, filtro «qué me falta» y la ficha de cada elemento.
import familiesJson from '../../../data/families.json';
import sourcesJson from '../../../data/sources.json';
import { ELEMENTS, elementByZ } from '../../rules/elements';
import type { World } from '../../sim/state';
import { drawText, wrapText } from '../font';
import { formatPercent, formatYear } from '../format';
import { VIEW_H, VIEW_W } from '../screen';
import { THEME, drawButton, drawPanel, drawScreen, type UiFrame } from '../ui/widgets';
import { drawIcon } from '../ui/icons';
import { tablePosition } from './tableLayout';

const FAMILIES = familiesJson as Record<string, { label: string; color: string }>;
const SOURCES = sourcesJson.sources as Record<string, { label: string; hint: string }>;
const FORGED = sourcesJson.forged as Record<string, string>;

const CELL_W = 20;
const CELL_H = 19;
/** Borde izquierdo de la tabla, centrada en la pantalla. */
const x0 = () => Math.round((VIEW_W - 18 * CELL_W) / 2);
const Y0 = 34;

/** Casilla del elemento `z` (también la usa la pantalla de elementos del editor). */
export function cellRect(z: number) {
  const { row, col } = tablePosition(z);
  const extra = row >= 7 ? 4 : 0;
  return { x: x0() + col * CELL_W, y: Y0 + row * CELL_H + extra, w: CELL_W - 1, h: CELL_H - 1 };
}

/** Texto de dónde y cuándo se forjó: «la colisión de Zorlak y Pepinus, año 2.300 millones». */
export function forgedText(world: World, z: number): string {
  const d = world.discovered[z];
  if (!d) return '';
  const names =
    d.names.length > 1
      ? `${d.names.slice(0, -1).join(', ')} y ${d.names.at(-1)}`
      : (d.names[0] ?? '');
  const how = (FORGED[d.factory] ?? d.factory).replace('{names}', names);
  return d.factory === 'bigbang'
    ? 'Estaba desde el principio'
    : `${how}, ${formatYear(d.year).toLowerCase()}`;
}

export class PeriodicTableScreen {
  open = false;
  selected: number | null = null;
  /** Se abre la ficha de un elemento (logro Cronista). */
  onRead: (z: number) => void = () => {};

  /** Tocar un elemento: abre su ficha (y avisa de que se leyó) o la cierra si ya estaba. */
  select(z: number): void {
    this.selected = this.selected === z ? null : z;
    if (this.selected === z) this.onRead(z);
  }
  missing = false;
  /** Momento (segundos de reloj) en que se descubrió cada elemento, para la animación. */
  private fresh = new Map<number, number>();

  markFresh(z: number, now: number): void {
    this.fresh.set(z, now);
  }

  draw(ctx: CanvasRenderingContext2D, ui: UiFrame, world: World, now: number, onClose: () => void) {
    drawScreen(ctx, ui, VIEW_W, VIEW_H);
    const count = Object.keys(world.discovered).length;
    drawText(ctx, 'Tabla periódica', 8, 8, THEME.gold, 2);
    drawText(ctx, `${count} de 118 · ${formatPercent(count / 118)}`, 8, 22, THEME.text);

    const close = { x: VIEW_W - 34, y: 2, w: 32, h: 28 };
    drawButton(ctx, close, { icon: 'close' });
    ui.button({ ...close, id: 'table:close', onPress: onClose });
    const filter = { x: VIEW_W - 34 - 92, y: 2, w: 90, h: 28 };
    drawButton(ctx, filter, { label: '¿Qué me falta?', active: this.missing });
    ui.button({ ...filter, id: 'table:missing', onPress: () => (this.missing = !this.missing) });

    for (const el of ELEMENTS) this.drawCell(ctx, ui, world, el.z, now);
    // Marcas de dónde van lantánidos y actínidos.
    for (const [row, mark] of [
      [5, '*'],
      [6, '**'],
    ] as const) {
      drawText(
        ctx,
        mark,
        x0() + 2 * CELL_W + CELL_W / 2,
        Y0 + row * CELL_H + 7,
        THEME.dim,
        1,
        'center',
      );
    }
    if (this.selected !== null) this.drawSheet(ctx, ui, world, this.selected);
  }

  private drawCell(
    ctx: CanvasRenderingContext2D,
    ui: UiFrame,
    world: World,
    z: number,
    now: number,
  ) {
    const el = elementByZ(z)!;
    const r = cellRect(z);
    const known = !!world.discovered[z];
    const color = FAMILIES[el.family]?.color ?? '#888888';
    const since = this.fresh.get(z);
    const glow = since !== undefined && now - since < 3 ? 1 - (now - since) / 3 : 0;
    if (known) {
      ctx.fillStyle = color;
      ctx.globalAlpha = 0.55 + 0.45 * glow;
      ctx.fillRect(r.x, r.y, r.w, r.h);
      ctx.globalAlpha = 1;
      if (glow > 0 && Math.floor(now * 8) % 2 === 0) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(r.x, r.y, r.w, 1);
        ctx.fillRect(r.x, r.y + r.h - 1, r.w, 1);
      }
      drawText(ctx, el.symbol, r.x + r.w / 2, r.y + 7, '#0a0c1c', 1, 'center');
    } else {
      ctx.fillStyle = this.missing ? '#2a2440' : '#14162a';
      ctx.fillRect(r.x, r.y, r.w, r.h);
      drawText(
        ctx,
        el.symbol,
        r.x + r.w / 2,
        r.y + 7,
        this.missing ? '#7a70a0' : '#2e3250',
        1,
        'center',
      );
    }
    if (this.selected === z) {
      ctx.fillStyle = THEME.gold;
      ctx.fillRect(r.x - 1, r.y - 1, r.w + 2, 1);
      ctx.fillRect(r.x - 1, r.y + r.h, r.w + 2, 1);
      ctx.fillRect(r.x - 1, r.y, 1, r.h);
      ctx.fillRect(r.x + r.w, r.y, 1, r.h);
    }
    ui.button({
      ...r,
      id: `table:${z}`,
      onPress: () => this.select(z),
    });
  }

  private drawSheet(ctx: CanvasRenderingContext2D, ui: UiFrame, world: World, z: number) {
    const el = elementByZ(z)!;
    const known = !!world.discovered[z];
    const w = 176;
    // La ficha se pone en el lado contrario a la casilla para no taparla.
    const x = tablePosition(z).col < 9 ? VIEW_W - w - 4 : 4;
    const y = 34;
    const h = VIEW_H - y - 4;
    drawPanel(ctx, { x, y, w, h });
    ui.panel({ x, y, w, h });
    const close = { x: x + w - 32, y, w: 32, h: 32 };
    drawIcon(ctx, 'close', close.x + 12, close.y + 6, THEME.text);
    ui.button({ ...close, id: 'table:sheet:close', onPress: () => (this.selected = null) });

    const family = FAMILIES[el.family];
    const tx = x + 8;
    let ty = y + 8;
    if (!known) {
      drawText(ctx, `${z} · ???`, tx, ty, THEME.dim, 2);
      ty += 18;
      const lines = this.missing
        ? wrapText(`Pista: ${SOURCES[el.source]?.hint ?? '?'}`, w - 16)
        : wrapText(
            'Todavía no existe en tu universo. Toca «¿Qué me falta?» para ver una pista.',
            w - 16,
          );
      for (const line of lines) {
        drawText(ctx, line, tx, ty, THEME.text);
        ty += 8;
      }
      return;
    }
    ctx.fillStyle = family?.color ?? '#888';
    ctx.fillRect(tx, ty, 26, 22);
    drawText(ctx, el.symbol, tx + 13, ty + 6, '#0a0c1c', 2, 'center');
    drawText(ctx, el.name, tx + 32, ty + 1, THEME.gold, 2);
    drawText(ctx, `${z} · ${family?.label ?? el.family}`, tx + 32, ty + 14, THEME.dim);
    ty += 30;
    const sections: Array<[string, string]> = [
      ['', el.fact],
      ['Dónde se forja', el.where || SOURCES[el.source]?.label || ''],
      ['Para qué sirve', el.uses],
      ['Forjado por primera vez', forgedText(world, z)],
    ];
    for (const [title, text] of sections) {
      if (!text) continue;
      if (title) {
        drawText(ctx, title, tx, ty, THEME.dim);
        ty += 8;
      }
      for (const line of wrapText(text, w - 16)) {
        drawText(ctx, line, tx, ty, THEME.text);
        ty += 7;
      }
      ty += 4;
    }
  }
}
