// La barra de abajo dentro de la superficie: Mover y los pinceles de terreno, en el mismo sitio y
// con el mismo aspecto que la barra de poderes del mapa (con páginas si no caben). Tocar el
// pincel ya elegido cambia su tamaño; los puntitos de la esquina lo enseñan.
import { PAN_TOOL, SURFACE_BUTTONS, isTapTool } from '../../input/surfaceTools';
import { powerBarLayout } from '../ui/hud';
import { THEME, drawButton, type UiFrame } from '../ui/widgets';

export interface ToolbarState {
  tool: string;
  /** Índice del tamaño de pincel y cuántos hay. */
  brush: number;
  brushSizes: number;
  page: number;
  onTool(id: string): void;
  onBrush(index: number): void;
  onPage(page: number): void;
  /** ¿Le falta el logro que lo desbloquea? Y qué decir al tocarlo. */
  isLocked?(reward: string): boolean;
  onLocked?(reward: string): void;
}

export function drawSurfaceToolbar(
  ctx: CanvasRenderingContext2D,
  ui: UiFrame,
  s: ToolbarState,
): void {
  const layout = powerBarLayout(SURFACE_BUTTONS.length, 0, s.page);
  if (layout.pager) {
    const r = layout.pager;
    drawButton(ctx, r, { label: `${(s.page % layout.pages) + 1}/${layout.pages}`, icon: 'next' });
    ui.button({
      ...r,
      id: 'surface:tools:page',
      onPress: () => s.onPage((s.page + 1) % layout.pages),
    });
  }
  for (const { index, rect: r } of layout.slots) {
    const b = SURFACE_BUTTONS[index]!;
    const active = b.id === s.tool;
    const locked = !!b.requires && !!s.isLocked?.(b.requires);
    drawButton(ctx, r, {
      icon: locked ? 'lock' : b.icon,
      label: b.label,
      short: b.short,
      active,
      disabled: locked,
    });
    if (b.id !== PAN_TOOL && !isTapTool(b)) {
      for (let i = 0; i < s.brushSizes; i++) {
        ctx.fillStyle = i <= s.brush ? (active ? THEME.gold : THEME.text) : THEME.dim;
        ctx.fillRect(r.x + r.w - 5, r.y + 4 + i * 3, 2, 2);
      }
    }
    ui.button({
      ...r,
      id: `surface:tool:${b.id}`,
      onPress: () => {
        if (locked) s.onLocked?.(b.requires!);
        else if (active && b.id !== PAN_TOOL && !isTapTool(b))
          s.onBrush((s.brush + 1) % Math.max(1, s.brushSizes));
        else s.onTool(b.id);
      },
    });
  }
}
