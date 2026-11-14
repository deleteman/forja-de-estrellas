// Tienda del dios (sección 11 del GDD): lo que tiene candado, por pestañas (mapa y superficie),
// con su precio y el logro que lo regala. Tocar un artículo abre su ficha con el botón Comprar
// (dos toques: así no se gasta polvo sin querer).
import type { AchievementDef } from '../../achievements/tracker';
import type { ItemStatus, Shop, ShopItem } from '../../achievements/shop';
import type { TitleBar, TitleDef } from '../../achievements/titles';
import { rules } from '../../rules/config';
import { POWERS } from '../../input/powers/registry';
import { SURFACE_BUTTONS } from '../../input/surfaceTools';
import { scenarioForReward } from '../../share/included';
import { drawText, wrapText } from '../font';
import { VIEW_H, VIEW_W } from '../screen';
import { drawIcon } from '../ui/icons';
import { drawTitleBar } from '../ui/titleBar';
import {
  MIN_BUTTON,
  THEME,
  drawButton,
  drawPanel,
  drawScreen,
  type Rect,
  type UiFrame,
} from '../ui/widgets';

export type ShopTab = 'map' | 'surface' | 'extras';

/** La recompensa del universo infinito (rules.json `map.infinite.reward`). */
const INFINITE_REWARD = rules.map.infinite.reward;

export const SHOP_TABS: ReadonlyArray<{ id: ShopTab; label: string }> = [
  { id: 'map', label: 'Mapa' },
  { id: 'surface', label: 'Superficie' },
  { id: 'extras', label: 'Extras' },
];

/** Ancho de cada pestaña (y el hueco entre ellas). */
export const TAB_W = 62;
const TAB_GAP = 2;

/** Rectángulos de las pestañas, a la izquierda del botón de cerrar (`closeX`). */
export function shopTabRects(closeX: number): Rect[] {
  const n = SHOP_TABS.length;
  return SHOP_TABS.map((_, i) => ({
    x: closeX - (n - i) * (TAB_W + TAB_GAP),
    y: 2,
    w: TAB_W,
    h: MIN_BUTTON,
  }));
}

/** Un artículo con lo que hace falta para enseñarlo: nombre, icono y pestaña. */
export interface ShopEntry {
  item: ShopItem;
  label: string;
  icon: string;
  tab: ShopTab;
}

/** De dónde sale cada artículo: el poder, el pincel o el escenario que abre su recompensa. */
const ENTRY_SOURCES: ReadonlyArray<(reward: string) => Omit<ShopEntry, 'item'> | undefined> = [
  (r) => {
    const p = POWERS.find((x) => x.requires === r);
    return p && { label: p.label, icon: p.icon, tab: 'map' };
  },
  (r) => {
    const b = SURFACE_BUTTONS.find((x) => x.requires === r);
    return b && { label: b.label, icon: b.icon, tab: 'surface' };
  },
  (r) => {
    const s = scenarioForReward(r);
    return s && { label: s.name, icon: 'new', tab: 'extras' };
  },
  (r) => (r === INFINITE_REWARD ? { label: 'Universo infinito', icon: 'infinite', tab: 'extras' } : undefined),
];

/** Nombre, icono y pestaña de cada artículo, sacados de lo que abre. */
export function shopEntries(items: readonly ShopItem[]): ShopEntry[] {
  const out: ShopEntry[] = [];
  for (const item of items) {
    const what = ENTRY_SOURCES.map((f) => f(item.reward)).find((e) => e);
    if (what) out.push({ item, ...what });
  }
  return out;
}

/** «o gratis con «Bum»» (sin destripar un logro oculto), o con un título. */
export function freeWithText(source: AchievementDef | undefined, title?: TitleDef): string {
  if (!source && title) return `o gratis con el título «${title.name}»`;
  if (!source) return 'Solo en la tienda';
  return source.hidden ? 'o gratis con un logro oculto' : `o gratis con el logro «${source.name}»`;
}

/** Lo que dice el botón de la ficha según cómo está el artículo. */
export function buyLabel(status: ItemStatus, price: number, balance: number): string {
  switch (status) {
    case 'gift':
      return 'Te lo regaló un logro';
    case 'bought':
      return 'Ya es tuyo';
    case 'buyable':
      return `Comprar · ${price} de polvo`;
    case 'poor':
      return `Te faltan ${price - balance} de polvo`;
  }
}

/** La segunda línea de una fila (la descripción entera va en la ficha). */
export function rowStatus(status: ItemStatus, price: number, balance: number): string {
  switch (status) {
    case 'gift':
      return 'regalo de un logro';
    case 'bought':
      return 'comprado';
    case 'buyable':
      return 'toca para comprarlo';
    case 'poor':
      return `te faltan ${price - balance}`;
  }
}

/** Debajo del saldo y la barra del título. */
const TOP = 46;
const ROW_H = 30;
const GAP = 2;

/** Filas de la lista: en dos columnas si caben, de arriba abajo. */
export function shopRows(count: number, w = VIEW_W): Rect[] {
  const cols = w >= 360 ? 2 : 1;
  const colW = Math.floor((w - 8 - (cols - 1) * GAP) / cols);
  return Array.from({ length: count }, (_, i) => ({
    x: 4 + (i % cols) * (colW + GAP),
    y: TOP + Math.floor(i / cols) * (ROW_H + GAP),
    w: colW,
    h: ROW_H,
  }));
}

export interface ShopActions {
  buy(reward: string): void;
  sourceOf(reward: string): AchievementDef | undefined;
  /** El título que lo regala, si no lo regala un logro. */
  titleOf?(reward: string): TitleDef | undefined;
  close(): void;
  /** Título de ahora y lo que falta para el siguiente. */
  title?: TitleBar;
}

export class ShopScreen {
  open = false;
  tab: ShopTab = 'map';
  /** Artículo con la ficha abierta. */
  selected: string | null = null;

  draw(ctx: CanvasRenderingContext2D, ui: UiFrame, shop: Shop, actions: ShopActions): void {
    drawScreen(ctx, ui, VIEW_W, VIEW_H);
    drawText(ctx, 'Tienda del dios', 8, 8, THEME.gold, 2);
    drawText(ctx, `Polvo de estrellas: ${shop.balance}`, 8, 20, THEME.text);
    if (actions.title) drawTitleBar(ctx, actions.title, 8, 27);
    const close = { x: VIEW_W - 34, y: 2, w: MIN_BUTTON, h: MIN_BUTTON };
    drawButton(ctx, close, { icon: 'close' });
    ui.button({ ...close, id: 'shop:close', onPress: actions.close });
    const tabs = shopTabRects(close.x);
    SHOP_TABS.forEach((t, i) => {
      const r = tabs[i]!;
      drawButton(ctx, r, { label: t.label, active: this.tab === t.id });
      ui.button({ ...r, id: `shop:tab:${t.id}`, onPress: () => (this.tab = t.id) });
    });

    const entries = shopEntries(shop.items).filter((e) => e.tab === this.tab);
    const rows = shopRows(entries.length);
    entries.forEach((e, i) => this.drawRow(ctx, ui, shop, e, rows[i]!));
    const chosen = entries.find((e) => e.item.reward === this.selected);
    if (chosen) this.drawDetail(ctx, ui, shop, chosen, actions);
  }

  private drawRow(
    ctx: CanvasRenderingContext2D,
    ui: UiFrame,
    shop: Shop,
    e: ShopEntry,
    r: Rect,
  ): void {
    const status = shop.status(e.item);
    const mine = status === 'gift' || status === 'bought';
    drawButton(ctx, r, { active: this.selected === e.item.reward });
    drawIcon(ctx, e.icon, r.x + 6, r.y + 11, mine ? THEME.gold : THEME.text);
    drawText(ctx, e.label, r.x + 20, r.y + 7, mine ? THEME.gold : THEME.text);
    const right = mine ? 'tuyo' : `${e.item.price}`;
    const color = status === 'poor' ? THEME.dim : mine ? THEME.gold : THEME.text;
    drawText(ctx, right, r.x + r.w - 6, r.y + 7, color, 1, 'right');
    drawText(ctx, rowStatus(status, e.item.price, shop.balance), r.x + 20, r.y + 17, THEME.dim);
    ui.button({
      ...r,
      id: `shop:${e.item.reward}`,
      onPress: () => (this.selected = e.item.reward),
    });
  }

  private drawDetail(
    ctx: CanvasRenderingContext2D,
    ui: UiFrame,
    shop: Shop,
    e: ShopEntry,
    actions: ShopActions,
  ): void {
    const w = Math.min(280, VIEW_W - 16);
    const lines = wrapText(e.item.text, w - 20);
    const h = 70 + lines.length * 8;
    const x = Math.round((VIEW_W - w) / 2);
    const y = Math.round((VIEW_H - h) / 2);
    // Tocar fuera cierra la ficha.
    ui.button({
      x: 0,
      y: 36,
      w: VIEW_W,
      h: VIEW_H - 36,
      id: 'shop:out',
      onPress: () => (this.selected = null),
    });
    ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
    ctx.fillRect(0, 36, VIEW_W, VIEW_H - 36);
    ctx.fillStyle = '#0a0c1c';
    ctx.fillRect(x, y, w, h);
    drawPanel(ctx, { x, y, w, h });
    ui.button({ x, y, w, h, id: 'shop:detail', onPress: () => {} });

    drawIcon(ctx, e.icon, x + 10, y + 10, THEME.gold, 2);
    drawText(ctx, e.label, x + 34, y + 10, THEME.gold, 2);
    let ty = y + 30;
    for (const line of lines) {
      drawText(ctx, line, x + 10, ty, THEME.text);
      ty += 8;
    }
    const free = freeWithText(actions.sourceOf(e.item.reward), actions.titleOf?.(e.item.reward));
    drawText(ctx, free, x + 10, ty + 2, THEME.dim);

    const status = shop.status(e.item);
    const button = { x: x + 10, y: y + h - MIN_BUTTON - 6, w: w - 20, h: MIN_BUTTON };
    drawButton(ctx, button, {
      label: buyLabel(status, e.item.price, shop.balance),
      active: status === 'buyable',
      disabled: status === 'poor',
    });
    if (status === 'buyable') {
      ui.button({ ...button, id: 'shop:buy', onPress: () => actions.buy(e.item.reward) });
    }
  }
}
