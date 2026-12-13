// Botones y paneles dibujados en el canvas. Cada fotograma se reconstruye la lista de botones
// (modo inmediato) y la entrada consulta esa lista para saber qué se ha tocado.
import { charsThatFit, drawText, measureText } from '../font';
import { drawIcon } from './icons';

export const THEME = {
  panel: 'rgba(10, 12, 28, 0.86)',
  panelBorder: '#2c3360',
  button: 'rgba(22, 26, 56, 0.9)',
  buttonActive: '#3a3270',
  border: '#3c4580',
  borderActive: '#ffd65a',
  text: '#c8d0f0',
  dim: '#5a6280',
  gold: '#ffd65a',
  warn: '#ff7a4a',
};

/** Tamaño mínimo de un botón en píxeles del canvas (≈ 44 px de pantalla en un móvil típico). */
export const MIN_BUTTON = 32;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Button extends Rect {
  id: string;
  onPress: () => void;
}

/** Algo que se puede tocar o arrastrar (un planeta en la vista de sistema). */
/** Un panel que se traga los toques; con `onPan`, arrastrarlo con un dedo mueve la vista. */
export interface Panel extends Rect {
  onPan?(dx: number, dy: number): void;
}

export interface Draggable extends Rect {
  id: string;
  /** Toque corto, con la posición del dedo en píxeles de canvas. */
  onTap(sx?: number, sy?: number): void;
  /** Mientras se arrastra, con la posición del dedo en píxeles de canvas. */
  onDrag?(sx: number, sy: number): void;
  /** Al soltar tras arrastrar. */
  onDrop?(sx: number, sy: number): void;
  /** Cada fotograma mientras el dedo sigue apoyado sin moverse, con los segundos que lleva. */
  onHold?(sx: number, sy: number, heldSec: number): void;
}

export function contains(r: Rect, x: number, y: number): boolean {
  return x >= r.x && y >= r.y && x < r.x + r.w && y < r.y + r.h;
}

/** Lo que la interfaz ocupa en este fotograma: botones y paneles que se tragan los toques. */
export class UiFrame {
  buttons: Button[] = [];
  panels: Panel[] = [];
  draggables: Draggable[] = [];

  reset(): void {
    this.buttons = [];
    this.panels = [];
    this.draggables = [];
  }

  draggable(d: Draggable): void {
    this.draggables.push(d);
  }

  /** El arrastrable más cercano a (x, y) de los que lo contienen. */
  draggableAt(x: number, y: number): Draggable | undefined {
    let best: Draggable | undefined;
    let bestD = Infinity;
    for (const d of this.draggables) {
      if (!contains(d, x, y)) continue;
      const dist = Math.hypot(d.x + d.w / 2 - x, d.y + d.h / 2 - y);
      if (dist < bestD) {
        best = d;
        bestD = dist;
      }
    }
    return best;
  }

  button(b: Button): void {
    this.buttons.push(b);
  }

  panel(r: Panel): void {
    this.panels.push(r);
  }

  /** El panel de más arriba (el último añadido) que contiene (x, y). */
  panelAt(x: number, y: number): Panel | undefined {
    for (let i = this.panels.length - 1; i >= 0; i--) {
      if (contains(this.panels[i]!, x, y)) return this.panels[i];
    }
    return undefined;
  }

  buttonAt(x: number, y: number): Button | undefined {
    for (let i = this.buttons.length - 1; i >= 0; i--) {
      const b = this.buttons[i]!;
      if (contains(b, x, y)) return b;
    }
    return undefined;
  }

  /** ¿Cae el punto sobre algún panel o botón? */
  covers(x: number, y: number): boolean {
    return !!this.buttonAt(x, y) || this.panels.some((p) => contains(p, x, y));
  }
}

/** Fondo opaco de una pantalla completa (tabla, logros...), que tapa el mapa. */
export function drawScreen(ctx: CanvasRenderingContext2D, ui: UiFrame, w: number, h: number): void {
  ctx.fillStyle = '#070814';
  ctx.fillRect(0, 0, w, h);
  drawPanel(ctx, { x: 0, y: 0, w, h });
  ui.panel({ x: 0, y: 0, w, h });
}

/** Margen de la placa alrededor del texto, en píxeles. */
export const PLATE_PAD = 2;

/** El rectángulo de la placa de un texto de una línea (fuente 3 × 5) dibujado en (x, y). */
export function plateRect(text: string, x: number, y: number, scale = 1): Rect {
  return {
    x: x - PLATE_PAD,
    y: y - PLATE_PAD,
    w: measureText(text, scale) + 2 * PLATE_PAD,
    h: 5 * scale + 2 * PLATE_PAD,
  };
}

/**
 * Texto suelto sobre la escena (fecha, avisos de la barra de tiempo): va sobre una placa oscura para
 * leerse con cualquier cosa detrás.
 */
export function drawPlatedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  color: string,
): void {
  if (!text) return;
  const r = plateRect(text, x, y);
  ctx.fillStyle = THEME.panel;
  ctx.fillRect(r.x, r.y, r.w, r.h);
  drawText(ctx, text, x, y, color);
}

export function drawPanel(ctx: CanvasRenderingContext2D, r: Rect): void {
  ctx.fillStyle = THEME.panel;
  ctx.fillRect(r.x, r.y, r.w, r.h);
  ctx.fillStyle = THEME.panelBorder;
  ctx.fillRect(r.x, r.y, r.w, 1);
  ctx.fillRect(r.x, r.y + r.h - 1, r.w, 1);
  ctx.fillRect(r.x, r.y, 1, r.h);
  ctx.fillRect(r.x + r.w - 1, r.y, 1, r.h);
}

export interface ButtonLook {
  label?: string;
  /** Nombre corto por si el largo no cabe. */
  short?: string;
  icon?: string;
  active?: boolean;
  disabled?: boolean;
  /** Colores propios del botón (la pantalla de título los usa cálidos); por defecto, THEME. */
  palette?: ButtonPalette;
}

export interface ButtonPalette {
  button: string;
  buttonActive: string;
  border: string;
  borderActive: string;
}

/** Margen que se deja a cada lado del texto dentro de un botón. */
export const LABEL_PAD = 2;

/**
 * El texto que cabe en `maxW` píxeles: el primero de los candidatos que quepa (p. ej. nombre
 * largo y nombre corto) y, si ninguno cabe, el último recortado.
 */
export function fitLabel(candidates: readonly string[], maxW: number): string {
  for (const c of candidates) if (measureText(c) <= maxW) return c;
  // Todos los glifos miden lo mismo: se recorta de una vez a los caracteres que caben.
  return [...(candidates.at(-1) ?? '')].slice(0, charsThatFit(maxW)).join('');
}

export function drawButton(ctx: CanvasRenderingContext2D, r: Rect, look: ButtonLook): void {
  const pal = look.palette ?? THEME;
  ctx.fillStyle = look.active ? pal.buttonActive : pal.button;
  ctx.fillRect(r.x, r.y, r.w, r.h);
  ctx.fillStyle = look.active ? pal.borderActive : pal.border;
  ctx.fillRect(r.x, r.y, r.w, 1);
  ctx.fillRect(r.x, r.y + r.h - 1, r.w, 1);
  ctx.fillRect(r.x, r.y, 1, r.h);
  ctx.fillRect(r.x + r.w - 1, r.y, 1, r.h);

  const color = look.disabled ? THEME.dim : look.active ? THEME.gold : THEME.text;
  const cx = r.x + r.w / 2;
  // El texto nunca se sale del botón: el nombre corto si el largo no cabe, o recortado.
  const label = look.label
    ? fitLabel([look.label, ...(look.short ? [look.short] : [])], r.w - 2 * LABEL_PAD)
    : undefined;
  if (look.icon && label) {
    drawIcon(ctx, look.icon, Math.round(cx - 8), r.y + 4, color, 2);
    drawText(ctx, label, cx, r.y + r.h - 8, color, 1, 'center');
  } else if (look.icon) {
    drawIcon(ctx, look.icon, Math.round(cx - 8), Math.round(r.y + r.h / 2 - 8), color, 2);
  } else if (label) {
    drawText(ctx, label, cx, Math.round(r.y + r.h / 2 - 2), color, 1, 'center');
  }
}
