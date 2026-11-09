// Menú principal (versión básica adelantada de la fase 7): sale al abrir el juego y con el botón
// de arriba a la derecha del mapa. Continuar, universo nuevo (con el tamaño del mapa; las leyes
// son las de ahora), retos, abrir un código y compartir este universo.
import { drawText } from '../font';
import { VIEW_H, VIEW_W } from '../screen';
import { MIN_BUTTON, THEME, drawButton, drawScreen, type Rect, type UiFrame } from '../ui/widgets';

export interface MenuActions {
  continue(): void;
  /** Universo nuevo con las leyes de ahora y el tamaño de mapa `sizeIndex`. */
  newGame(sizeIndex: number): void;
  openCode(): void;
  share(): void;
}

export interface MenuState {
  /** Tamaños de mapa (columnas, filas) y el de la partida actual. */
  mapSizes: readonly number[][];
  currentSize: number;
  /** Retos todavía no disponibles: el botón sale apagado. */
  challengesReady: boolean;
}

export type MenuPage = 'main' | 'new';

const ITEM_W = 176;
const ITEM_GAP = 4;
const TOP = 44;

/** Rectángulos de los `count` botones del menú, centrados y en columna. */
export function menuItems(count: number, w = VIEW_W, h = VIEW_H): Rect[] {
  const total = count * MIN_BUTTON + (count - 1) * ITEM_GAP;
  const top = Math.max(TOP, Math.floor((h - total) / 2) + 12);
  const x = Math.floor((w - ITEM_W) / 2);
  return Array.from({ length: count }, (_, i) => ({
    x,
    y: top + i * (MIN_BUTTON + ITEM_GAP),
    w: ITEM_W,
    h: MIN_BUTTON,
  }));
}

/** Botones de tamaño de mapa en una fila, del ancho de la columna del menú. */
export function sizeButtons(count: number, y: number, w = VIEW_W): Rect[] {
  const x0 = Math.floor((w - ITEM_W) / 2);
  const bw = Math.floor((ITEM_W - (count - 1) * ITEM_GAP) / Math.max(1, count));
  return Array.from({ length: count }, (_, i) => ({
    x: x0 + i * (bw + ITEM_GAP),
    y,
    w: bw,
    h: MIN_BUTTON,
  }));
}

export class MainMenu {
  open = false;
  page: MenuPage = 'main';
  /** Tamaño elegido para el universo nuevo (null = el de la partida actual). */
  private size: number | null = null;

  close(): void {
    this.open = false;
    this.page = 'main';
    this.size = null;
  }

  draw(ctx: CanvasRenderingContext2D, ui: UiFrame, state: MenuState, actions: MenuActions): void {
    drawScreen(ctx, ui, VIEW_W, VIEW_H);
    drawText(ctx, 'Forja de Estrellas', VIEW_W / 2, 14, THEME.gold, 2, 'center');
    if (this.page === 'new') this.drawNew(ctx, ui, state, actions);
    else this.drawMain(ctx, ui, state, actions);
  }

  private drawMain(ctx: CanvasRenderingContext2D, ui: UiFrame, s: MenuState, a: MenuActions): void {
    const items: Array<{ id: string; label: string; disabled?: boolean; press(): void }> = [
      { id: 'continue', label: 'Continuar', press: a.continue },
      { id: 'new', label: 'Universo nuevo', press: () => (this.page = 'new') },
      {
        id: 'challenges',
        label: s.challengesReady ? 'Retos' : 'Retos (pronto)',
        disabled: !s.challengesReady,
        press: () => {},
      },
      { id: 'open', label: 'Abrir código', press: a.openCode },
      { id: 'share', label: 'Compartir este universo', press: a.share },
    ];
    menuItems(items.length).forEach((r, i) => {
      const it = items[i]!;
      drawButton(ctx, r, { label: it.label, disabled: it.disabled, active: i === 0 });
      if (!it.disabled) ui.button({ ...r, id: `menu:${it.id}`, onPress: it.press });
    });
  }

  private drawNew(ctx: CanvasRenderingContext2D, ui: UiFrame, s: MenuState, a: MenuActions): void {
    const [label, sizesRow, start, back] = menuItems(4);
    const chosen = this.size ?? s.currentSize;
    drawText(ctx, 'Tamaño del mapa', VIEW_W / 2, label!.y + 12, THEME.text, 1, 'center');
    drawText(
      ctx,
      'Las leyes son las de ahora (cámbialas antes con el botón de leyes)',
      VIEW_W / 2,
      label!.y + 22,
      THEME.dim,
      1,
      'center',
    );
    sizeButtons(s.mapSizes.length, sizesRow!.y).forEach((r, i) => {
      const [cols, rows] = s.mapSizes[i]!;
      drawButton(ctx, r, { label: `${cols}×${rows}`, short: `${cols}`, active: i === chosen });
      ui.button({ ...r, id: `menu:size:${i}`, onPress: () => (this.size = i) });
    });
    drawButton(ctx, start!, { label: 'Empezar', active: true });
    ui.button({ ...start!, id: 'menu:start', onPress: () => a.newGame(chosen) });
    drawButton(ctx, back!, { label: 'Atrás' });
    ui.button({
      ...back!,
      id: 'menu:back',
      onPress: () => {
        this.page = 'main';
        this.size = null;
      },
    });
  }
}
