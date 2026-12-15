// La aurora de un fogonazo (fase 11, hito 6; anexo 2 §6): cortinas de luz que ondulan en lo alto
// de la vista mientras el fogonazo llega al planeta. Colores, fuerza y duración en
// data/reactions.json (`sky` de la reacción). Solo dibuja.
import type { SkyDef } from '../sim/people/reactions';

/** Ancho de cada franja vertical de la cortina, en píxeles de la vista. */
const STRIP = 4;

/** Una cortina por color, en el tercio de arriba de `area`, con la fuerza de `sky.strength`. */
export function drawAurora(
  ctx: CanvasRenderingContext2D,
  sky: { sky: SkyDef; strength: number },
  area: { x: number; y: number; w: number; h: number },
  time: number,
): void {
  const { colors, alpha } = sky.sky;
  const a = alpha * Math.max(0, Math.min(1, sky.strength));
  if (a <= 0 || colors.length === 0) return;
  const band = area.h / 3;
  ctx.save();
  colors.forEach((color, k) => {
    ctx.fillStyle = color;
    const phase = k * 2.1;
    for (let x = 0; x < area.w; x += STRIP) {
      const wave = Math.sin(x * 0.02 + time * 0.8 + phase) * 0.5 + 0.5;
      const flicker = Math.sin(x * 0.11 - time * 2.3 + phase * 3) * 0.5 + 0.5;
      const top = area.y + band * (0.15 + (0.25 * k) / colors.length) + wave * band * 0.25;
      const h = band * (0.35 + 0.4 * flicker);
      ctx.globalAlpha = (a * (0.4 + 0.6 * wave)) / colors.length;
      ctx.fillRect(area.x + x, Math.round(top), STRIP, Math.round(h));
    }
  });
  ctx.restore();
}
