// Barra del título (sección 11 del GDD), arriba de Logros y de la Tienda: el título de ahora,
// «Te faltan 12 para Arquitecto de mundos» y una rayita con lo andado hasta el siguiente.
import type { TitleBar } from '../../achievements/titles';
import { drawText } from '../font';
import { THEME } from './widgets';

/** Alto que ocupa: dos líneas de texto y la rayita. */
export const TITLE_BAR_H = 17;

/** Ancho de la rayita de progreso. */
export const TITLE_BAR_W = 60;

/** Píxeles rellenos de la rayita (al menos 1 si se ha andado algo). */
export function titleBarFill(fraction: number, w = TITLE_BAR_W): number {
  if (fraction <= 0) return 0;
  return Math.max(1, Math.min(w, Math.round(fraction * w)));
}

/**
 * Dibuja la barra con su esquina en (x, y). `align` 'right' la pega a la derecha de x
 * (en Logros va arriba a la derecha; en la Tienda, a la izquierda).
 */
export function drawTitleBar(
  ctx: CanvasRenderingContext2D,
  bar: TitleBar,
  x: number,
  y: number,
  align: 'left' | 'right' = 'left',
  /** Algo más en la primera línea, tras el título (en Logros, el polvo ganado). */
  extra = '',
): void {
  drawText(ctx, bar.current.name + extra, x, y, THEME.gold, 1, align);
  drawText(ctx, bar.text, x, y + 7, THEME.dim, 1, align);
  const left = align === 'right' ? x - TITLE_BAR_W : x;
  ctx.fillStyle = '#2e3250';
  ctx.fillRect(left, y + 14, TITLE_BAR_W, 2);
  ctx.fillStyle = THEME.gold;
  ctx.fillRect(left, y + 14, titleBarFill(bar.fraction), 2);
}
