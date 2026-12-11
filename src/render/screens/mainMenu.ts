// Menú principal (versión básica adelantada de la fase 7): sale al abrir el juego y con el botón
// de arriba a la derecha del mapa. La página principal es la pantalla de título de la maqueta B
// (titleScreen.ts: estrella a la izquierda, título y botones a la derecha). Continuar, universo nuevo (con el tamaño del mapa; las leyes
// son las de ahora, o uno de los escenarios incluidos), retos, editor de escenarios, abrir un
// código y compartir este universo.
import type { ScenarioChoice } from '../../share/included';
import type { SizeChoice } from './mapSizes';
import { ChangelogPage, changelogButton, cornerLabel } from './changelogPage';
import { drawText, wrapText } from '../font';
import { VIEW_H, VIEW_W } from '../screen';
import {
  MIN_BUTTON,
  THEME,
  drawButton,
  drawPanel,
  type ButtonPalette,
  type Rect,
  type UiFrame,
} from '../ui/widgets';
import { TITLE_COLUMN_W, TITLE_SIDE } from './titleArt';
import { TitleBackdrop } from './titleScreen';

export interface MenuActions {
  continue(): void;
  /** Universo nuevo con las leyes de ahora y el tamaño de mapa `sizeIndex`. */
  newGame(sizeIndex: number): void;
  /** Universo nuevo desde un escenario incluido (Guardería, Cementerio...). */
  newScenario(id: string): void;
  openCode(): void;
  share(): void;
  /** Modo editor sobre el universo de ahora. */
  editor(): void;
  /** Pantalla de retos. */
  challenges(): void;
  /** Deja la prueba y vuelve al diseño (en el taller del editor). */
  backToEditor(): void;
  /** Sale del taller y vuelve a la partida. */
  exitEditor(): void;
}

export interface MenuState {
  /** Tamaños de mapa (screens/mapSizes.ts, el infinito al final) y el de la partida actual. */
  mapSizes: readonly SizeChoice[];
  /** Texto del candado de una recompensa (el del infinito). */
  lockedText?(reward: string): string;
  currentSize: number;
  /** Sin retos incluidos el botón sale apagado. */
  challengesReady: boolean;
  /** Taller del editor abierto (`edit` o `test`), o null en la partida. */
  workshop: 'edit' | 'test' | null;
  /** Escenarios incluidos que se pueden empezar (con su candado, si lo tienen). */
  scenarios: readonly ScenarioChoice[];
}

export interface MenuItem {
  id: string;
  label: string;
  disabled?: boolean;
  press(): void;
}

/**
 * Las opciones de la página principal. En el taller del editor solo se sigue (editando o probando),
 * se vuelve al diseño o se sale a la partida: lo demás cambiaría de universo.
 */
export function mainMenuItems(s: MenuState, a: MenuActions, openNew: () => void): MenuItem[] {
  if (s.workshop === 'edit') {
    return [
      { id: 'continue', label: 'Volver al editor', press: a.continue },
      { id: 'exit-editor', label: 'Salir del editor', press: a.exitEditor },
    ];
  }
  if (s.workshop === 'test') {
    return [
      { id: 'continue', label: 'Seguir probando', press: a.continue },
      { id: 'back-editor', label: 'Volver al editor', press: a.backToEditor },
      { id: 'exit-editor', label: 'Salir del editor', press: a.exitEditor },
    ];
  }
  return [
    { id: 'continue', label: 'Continuar', press: a.continue },
    { id: 'new', label: 'Universo nuevo', press: openNew },
    {
      id: 'challenges',
      label: s.challengesReady ? 'Retos' : 'Retos (pronto)',
      disabled: !s.challengesReady,
      press: a.challenges,
    },
    { id: 'editor', label: 'Editor de escenarios', press: a.editor },
    { id: 'open', label: 'Abrir código', press: a.openCode },
    { id: 'share', label: 'Compartir este universo', press: a.share },
  ];
}

export type MenuPage = 'main' | 'new' | 'changelog';

const ITEM_W = TITLE_COLUMN_W;
const ITEM_GAP = 4;
const TOP = 44;

/** Botones cálidos de la pantalla de título (maqueta B); el elegido sigue morado y dorado. */
export const TITLE_BUTTONS: ButtonPalette = {
  button: 'rgba(30, 14, 14, 0.88)',
  buttonActive: '#3a3270',
  border: '#7a4a34',
  borderActive: '#ffd65a',
};

/** Rectángulos de los `count` botones del menú, en columna a la derecha (la estrella va a la izquierda). */
export function menuItems(count: number, w = VIEW_W, h = VIEW_H): Rect[] {
  const total = count * MIN_BUTTON + (count - 1) * ITEM_GAP;
  const top = Math.max(TOP, Math.floor((h - total) / 2) + 12);
  const x = w - TITLE_SIDE - ITEM_W;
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

/** Vacío (el universo de siempre, con el tamaño elegido) o un escenario incluido. */
export const EMPTY_CHOICE = 'empty';

const SIDE = 8;

/** La página de Universo nuevo: fila de escenarios arriba y Empezar y Atrás abajo. */
export function newPageLayout(count: number, w = VIEW_W, h = VIEW_H) {
  const bw = Math.floor((w - 2 * SIDE - (count - 1) * ITEM_GAP) / Math.max(1, count));
  const choices = Array.from({ length: count }, (_, i) => ({
    x: SIDE + i * (bw + ITEM_GAP),
    y: 32,
    w: bw,
    h: MIN_BUTTON,
  }));
  const x = Math.floor((w - ITEM_W) / 2);
  const back = { x, y: h - MIN_BUTTON - 6, w: ITEM_W, h: MIN_BUTTON };
  const start = { ...back, y: back.y - MIN_BUTTON - ITEM_GAP };
  const sizes = { ...back, y: start.y - MIN_BUTTON - 2 * ITEM_GAP };
  return { choices, text: choices[0]!.y + MIN_BUTTON + 8, sizes, start, back };
}

/** Lo que se dice del elegido: su descripción y, si tiene candado, cómo conseguirlo. */
export function choiceLines(c: ScenarioChoice | null, maxW: number): string[] {
  if (!c) return ['Solo hidrógeno y helio: lo fabricas todo tú.', 'Las leyes son las de ahora.'];
  const lines = [...wrapText(c.description, maxW), `Mapa de ${c.cols} × ${c.rows} celdas.`];
  if (c.locked) lines.push(c.locked);
  return lines;
}

export class MainMenu {
  open = false;
  page: MenuPage = 'main';
  /** Tamaño elegido para el universo nuevo (null = el de la partida actual). */
  private size: number | null = null;
  /** Vacío o el id del escenario incluido elegido. */
  choice = EMPTY_CHOICE;

  close(): void {
    this.open = false;
    this.page = 'main';
    this.size = null;
    this.choice = EMPTY_CHOICE;
    this.changelog.reset();
  }

  private readonly changelog = new ChangelogPage();

  private readonly backdrop = new TitleBackdrop();

  /** `clock`: segundos reales (la estrella hierve y el fondo se mueve también en pausa). */
  draw(
    ctx: CanvasRenderingContext2D,
    ui: UiFrame,
    state: MenuState,
    actions: MenuActions,
    clock = 0,
  ): void {
    const full = { x: 0, y: 0, w: VIEW_W, h: VIEW_H };
    const layout = this.backdrop.layout(VIEW_W, VIEW_H, changelogButton());
    const main = this.page === 'main';
    this.backdrop.draw(ctx, VIEW_W, VIEW_H, layout, clock, main);
    ui.panel(full);
    if (main) {
      this.backdrop.drawTitle(ctx, layout);
      this.drawMain(ctx, ui, state, actions);
      return;
    }
    drawPanel(ctx, full);
    drawText(ctx, 'Forja de Estrellas', VIEW_W / 2, 14, THEME.gold, 2, 'center');
    if (this.page === 'new') this.drawNew(ctx, ui, state, actions);
    else this.changelog.draw(ctx, ui, () => (this.page = 'main'));
  }

  private drawMain(ctx: CanvasRenderingContext2D, ui: UiFrame, s: MenuState, a: MenuActions): void {
    const items = mainMenuItems(s, a, () => (this.page = 'new'));
    menuItems(items.length).forEach((r, i) => {
      const it = items[i]!;
      drawButton(ctx, r, {
        label: it.label,
        disabled: it.disabled,
        active: i === 0,
        palette: TITLE_BUTTONS,
      });
      if (!it.disabled) ui.button({ ...r, id: `menu:${it.id}`, onPress: it.press });
    });
    const corner = changelogButton();
    drawButton(ctx, corner, { label: cornerLabel() });
    ui.button({
      ...corner,
      id: 'menu:changelog',
      onPress: () => {
        this.changelog.reset();
        this.page = 'changelog';
      },
    });
  }

  private drawNew(ctx: CanvasRenderingContext2D, ui: UiFrame, s: MenuState, a: MenuActions): void {
    const options = [{ id: EMPTY_CHOICE, name: 'Vacío' }, ...s.scenarios];
    const layout = newPageLayout(options.length);
    const picked = s.scenarios.find((c) => c.id === this.choice) ?? null;
    options.forEach((o, i) => {
      const r = layout.choices[i]!;
      const locked = 'locked' in o && !!o.locked;
      const short = o.name.split(' ')[0];
      drawButton(ctx, r, {
        label: o.name,
        ...(short ? { short } : {}),
        active: o.id === (picked?.id ?? EMPTY_CHOICE),
        disabled: locked,
      });
      ui.button({ ...r, id: `menu:pick:${o.id}`, onPress: () => (this.choice = o.id) });
    });
    let y = layout.text;
    for (const line of choiceLines(picked, VIEW_W - 32)) {
      const lock = picked?.locked === line;
      drawText(ctx, line, VIEW_W / 2, y, lock ? THEME.gold : THEME.text, 1, 'center');
      y += 9;
    }
    if (!picked) {
      const chosen = this.size ?? s.currentSize;
      drawText(ctx, 'Tamaño del mapa', VIEW_W / 2, layout.sizes.y - 9, THEME.dim, 1, 'center');
      sizeButtons(s.mapSizes.length, layout.sizes.y).forEach((r, i) => {
        const c = s.mapSizes[i]!;
        drawButton(ctx, r, {
          label: c.label,
          short: c.short,
          active: i === chosen,
          disabled: !!c.locked,
        });
        ui.button({ ...r, id: `menu:size:${i}`, onPress: () => (this.size = i) });
      });
    }
    const sizeLock = picked ? null : (s.mapSizes[this.size ?? s.currentSize]?.locked ?? null);
    if (sizeLock) {
      const text = s.lockedText?.(sizeLock) ?? 'Todavía no disponible';
      drawText(ctx, text, VIEW_W / 2, layout.sizes.y - 19, THEME.gold, 1, 'center');
    }
    const blocked = !!picked?.locked || !!sizeLock;
    drawButton(ctx, layout.start, { label: 'Empezar', active: !blocked, disabled: blocked });
    if (!blocked) {
      const start = picked
        ? () => a.newScenario(picked.id)
        : () => a.newGame(this.size ?? s.currentSize);
      ui.button({ ...layout.start, id: 'menu:start', onPress: start });
    }
    drawButton(ctx, layout.back, { label: 'Atrás' });
    ui.button({
      ...layout.back,
      id: 'menu:back',
      onPress: () => {
        this.page = 'main';
        this.size = null;
        this.choice = EMPTY_CHOICE;
      },
    });
  }
}
