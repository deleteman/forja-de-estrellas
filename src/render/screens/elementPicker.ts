// Selector de elemento para Sembrar y el Asteroide: solo aparecen los que ya existen en este
// universo. Si no caben en una pantalla, van por páginas.
import familiesJson from '../../../data/families.json';
import { elementByZ } from '../../rules/elements';
import type { World } from '../../sim/state';
import { drawText } from '../font';
import { VIEW_H, VIEW_W } from '../screen';
import { MIN_BUTTON, THEME, drawButton, drawScreen, type Rect, type UiFrame } from '../ui/widgets';

const FAMILIES = familiesJson as Record<string, { color: string }>;
const TILE = 32;
const GRID_TOP = 40;

/** Casillas por fila y filas por página. */
/** Casillas por fila y filas por página (dependen del tamaño de la pantalla). */
export function pickerCols(): number {
  return Math.floor((VIEW_W - 8 + 1) / (TILE + 1));
}
export function pickerRows(): number {
  return Math.floor((VIEW_H - GRID_TOP + 1) / (TILE + 1));
}
export function pickerPerPage(): number {
  return pickerCols() * pickerRows();
}

/** Casilla del elemento número `i` de su página. */
export function pickerTile(i: number): Rect {
  return {
    x: 4 + (i % pickerCols()) * (TILE + 1),
    y: GRID_TOP + Math.floor(i / pickerCols()) * (TILE + 1),
    w: TILE,
    h: TILE,
  };
}

export function pickerPages(count: number): number {
  return Math.max(1, Math.ceil(count / pickerPerPage()));
}

export class ElementPicker {
  private _open = false;
  selected: number | null = null;
  page = 0;
  /** Al abrir se pone en la página del elemento elegido. */
  private wantsSelectedPage = false;

  get open(): boolean {
    return this._open;
  }

  set open(value: boolean) {
    if (value && !this._open) this.wantsSelectedPage = true;
    this._open = value;
  }

  draw(ctx: CanvasRenderingContext2D, ui: UiFrame, world: World, onClose: () => void) {
    drawScreen(ctx, ui, VIEW_W, VIEW_H);
    drawText(ctx, '¿Qué elemento?', 8, 10, THEME.gold, 2);
    const close = { x: VIEW_W - 34, y: 2, w: MIN_BUTTON, h: MIN_BUTTON };
    drawButton(ctx, close, { icon: 'close' });
    ui.button({ ...close, id: 'picker:close', onPress: onClose });

    const zs = Object.keys(world.discovered)
      .map(Number)
      .sort((a, b) => a - b);
    const pages = pickerPages(zs.length);
    if (this.wantsSelectedPage) {
      const at = this.selected === null ? -1 : zs.indexOf(this.selected);
      this.page = at >= 0 ? Math.floor(at / pickerPerPage()) : 0;
      this.wantsSelectedPage = false;
    }
    this.page = Math.min(Math.max(0, this.page), pages - 1);

    if (pages > 1) {
      const prev = { x: close.x - 2 * (MIN_BUTTON + 2) - 24, y: 2, w: MIN_BUTTON, h: MIN_BUTTON };
      const next = { x: close.x - MIN_BUTTON - 4, y: 2, w: MIN_BUTTON, h: MIN_BUTTON };
      drawButton(ctx, prev, { icon: 'back', disabled: this.page === 0 });
      drawButton(ctx, next, { icon: 'next', disabled: this.page === pages - 1 });
      drawText(
        ctx,
        `${this.page + 1}/${pages}`,
        (prev.x + prev.w + next.x) / 2,
        16,
        THEME.text,
        1,
        'center',
      );
      ui.button({
        ...prev,
        id: 'picker:prev',
        onPress: () => (this.page = Math.max(0, this.page - 1)),
      });
      ui.button({
        ...next,
        id: 'picker:next',
        onPress: () => (this.page = Math.min(pages - 1, this.page + 1)),
      });
    }

    zs.slice(this.page * pickerPerPage(), (this.page + 1) * pickerPerPage()).forEach((z, i) => {
      const el = elementByZ(z);
      if (!el) return;
      const r = pickerTile(i);
      ctx.fillStyle = FAMILIES[el.family]?.color ?? '#888';
      ctx.globalAlpha = this.selected === z ? 1 : 0.6;
      ctx.fillRect(r.x, r.y, r.w, r.h);
      ctx.globalAlpha = 1;
      drawText(ctx, el.symbol, r.x + r.w / 2, r.y + 8, '#0a0c1c', 2, 'center');
      drawText(ctx, String(z), r.x + r.w / 2, r.y + 24, '#0a0c1c', 1, 'center');
      ui.button({
        ...r,
        id: `picker:${z}`,
        onPress: () => {
          this.selected = z;
          onClose();
        },
      });
    });
  }
}
