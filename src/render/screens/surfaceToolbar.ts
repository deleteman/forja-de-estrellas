// La barra de abajo dentro de la superficie: Mover y los pinceles de terreno, en el mismo sitio y
// con el mismo aspecto que la barra de poderes del mapa (con páginas si no caben): solo el icono,
// y al tocar uno su nombre sale encima TIP_SECONDS. Tocar el pincel ya elegido cambia su tamaño;
// los puntitos de la esquina lo enseñan.
import { PAN_TOOL, SURFACE_BUTTONS, isTapTool, type SurfaceButton } from '../../input/surfaceTools';
import { TIP_SECONDS, drawBarTip, powerBarLayout } from '../ui/hud';
import { THEME, drawButton, type ButtonLook, type Rect, type UiFrame } from '../ui/widgets';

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
  /** El último botón tocado y cuándo (segundos de `now`): su nombre sale en un globo. */
  tip?: { id: string; at: number } | null;
  now?: number;
  onTip?(id: string): void;
}

/** Cómo se ve un botón de la barra: solo el icono (el nombre sale en el globo al tocar). */
export function toolButtonLook(b: SurfaceButton, active: boolean, locked: boolean): ButtonLook {
  return { icon: locked ? 'lock' : b.icon, active, disabled: locked };
}

export function drawSurfaceToolbar(
  ctx: CanvasRenderingContext2D,
  ui: UiFrame,
  s: ToolbarState,
): void {
  const layout = powerBarLayout(SURFACE_BUTTONS.length, 0, s.page);
  if (layout.pager) {
    const r = layout.pager;
    drawButton(ctx, r, { icon: 'next' });
    ui.button({
      ...r,
      id: 'surface:tools:page',
      onPress: () => s.onPage((s.page + 1) % layout.pages),
    });
  }
  const named = new Map<string, { r: Rect; text: string }>();
  for (const { index, rect: r } of layout.slots) {
    const b = SURFACE_BUTTONS[index]!;
    const active = b.id === s.tool;
    const locked = !!b.requires && !!s.isLocked?.(b.requires);
    drawButton(ctx, r, toolButtonLook(b, active, locked));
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
        s.onTip?.(b.id);
        if (locked) s.onLocked?.(b.requires!);
        else if (active && b.id !== PAN_TOOL && !isTapTool(b))
          s.onBrush((s.brush + 1) % Math.max(1, s.brushSizes));
        else s.onTool(b.id);
      },
    });
    named.set(b.id, { r, text: b.label });
  }
  const age = s.tip && s.now !== undefined ? s.now - s.tip.at : Infinity;
  const shown = s.tip ? named.get(s.tip.id) : undefined;
  if (shown && age >= 0 && age < TIP_SECONDS) drawBarTip(ctx, shown.r, shown.text, age);
}
