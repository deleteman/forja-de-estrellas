// Barra del modo editor: va arriba a la izquierda en lugar de la del tiempo (en el editor el
// tiempo no corre). Título, Elementos, Guardar, Probar y Salir, y debajo el título del escenario.
// Durante la prueba, una franja arriba con «Volver al editor».
import { drawText, wrapText } from '../font';
import { TIME_BAR_RIGHT } from './challengeStrip';
import { VIEW_W } from '../screen';
import { MIN_BUTTON, THEME, drawButton, drawPanel, type Rect, type UiFrame } from './widgets';

export interface EditorBarActions {
  title(): void;
  elements(): void;
  save(): void;
  test(): void;
  exit(): void;
}

const BUTTON_W = 52;
const GAP = 1;

/** Rectángulos de los `count` botones de la barra, en fila desde la esquina. */
export function editorBarButtons(count: number): Rect[] {
  return Array.from({ length: count }, (_, i) => ({
    x: 2 + i * (BUTTON_W + GAP),
    y: 2,
    w: BUTTON_W,
    h: MIN_BUTTON,
  }));
}

export function drawEditorBar(
  ctx: CanvasRenderingContext2D,
  ui: UiFrame,
  title: string,
  description: string,
  a: EditorBarActions,
): void {
  const items: Array<[string, string, () => void, boolean?]> = [
    ['title', 'Título', a.title],
    ['elements', 'Elementos', a.elements],
    ['save', 'Guardar', a.save, true],
    ['test', 'Probar', a.test],
    ['exit', 'Salir', a.exit],
  ];
  const rects = editorBarButtons(items.length);
  items.forEach(([id, label, onPress, active], i) => {
    const r = rects[i]!;
    drawButton(ctx, r, { label, short: label.slice(0, 5), active });
    ui.button({ ...r, id: `editor:${id}`, onPress });
  });
  const y = 2 + MIN_BUTTON + 4;
  drawText(ctx, `EDITOR · ${title}`, 4, y, THEME.gold);
  if (description) drawText(ctx, description, 4, y + 8, THEME.dim);
  drawText(ctx, 'Tiempo parado · todos los poderes', 4, y + (description ? 16 : 8), THEME.dim);
}

/** Franja de la prueba: entre los botones del tiempo y los laterales, con su botón. */
export function testStripLayout(w = VIEW_W): { panel: Rect; back: Rect } {
  const x = TIME_BAR_RIGHT;
  const panel = { x, y: 2, w: Math.max(80, w - MIN_BUTTON - 6 - x), h: MIN_BUTTON };
  const back = { x, y: panel.y + panel.h + 2, w: 96, h: MIN_BUTTON };
  return { panel, back };
}

export function drawTestStrip(
  ctx: CanvasRenderingContext2D,
  ui: UiFrame,
  title: string,
  back: () => void,
): void {
  const { panel, back: r } = testStripLayout();
  ctx.fillStyle = 'rgba(10, 12, 28, 0.8)';
  ctx.fillRect(panel.x, panel.y, panel.w, panel.h);
  drawPanel(ctx, panel);
  const [line = ''] = wrapText(`Probando «${title}»`, panel.w - 8);
  drawText(ctx, line, panel.x + 4, panel.y + 6, THEME.gold);
  drawText(ctx, 'No cambia tu diseño', panel.x + 4, panel.y + 15, THEME.dim);
  drawButton(ctx, r, { label: 'Volver al editor', short: 'Editor', active: true });
  ui.button({ ...r, id: 'editor:back', onPress: back });
}
