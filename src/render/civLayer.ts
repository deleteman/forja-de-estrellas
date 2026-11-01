// Lo que se ve de las civilizaciones en la vista de región: un anillo de su color alrededor de
// cada estrella que reclaman y rutas de luz entre sus sistemas (sección 7 del GDD).
import type { Rules } from '../rules/config';
import { NAMES } from '../rules/names';
import { currentRadius } from '../sim/bodies';
import type { Civ } from '../sim/civ';
import { findBody, type World } from '../sim/state';
import type { Camera } from './camera';
import { drawRing } from './starLayer';

/** Colores de las civilizaciones: la paleta del diseñador en data/names.json. */
export const CIV_COLORS: readonly string[] = NAMES.palette;

export function paletteColor(index: number): string {
  const n = CIV_COLORS.length;
  return CIV_COLORS[((index % n) + n) % n]!;
}

/** Color principal de la civilización (el primero de su bandera). */
export function civColor(civ: Civ): string {
  return paletteColor(civ.flag?.colors[0] ?? civ.color);
}

/** Ruta: cada sistema se une al más cercano de los anteriores (un árbol, sin cruces de más). */
export function civRoutes(world: World, civ: Civ): Array<[number, number]> {
  const stars = civ.systems.map((id) => findBody(world, id)).filter((s) => s !== undefined);
  const routes: Array<[number, number]> = [];
  for (let i = 1; i < stars.length; i++) {
    const s = stars[i]!;
    let best = stars[0]!;
    for (const o of stars.slice(0, i)) {
      if (Math.hypot(o.x - s.x, o.y - s.y) < Math.hypot(best.x - s.x, best.y - s.y)) best = o;
    }
    routes.push([best.id, s.id]);
  }
  return routes;
}

export function drawCivs(
  ctx: CanvasRenderingContext2D,
  camera: Camera,
  world: World,
  rules: Rules,
  timeSec: number,
): void {
  for (const civ of world.civs) {
    const color = civColor(civ);
    for (const [a, b] of civRoutes(world, civ)) {
      const sa = findBody(world, a)!;
      const sb = findBody(world, b)!;
      const [x0, y0] = camera.toScreen(sa.x, sa.y);
      const [x1, y1] = camera.toScreen(sb.x, sb.y);
      const steps = Math.hypot(x1 - x0, y1 - y0);
      const shift = Math.floor(timeSec * 8) % 4;
      ctx.fillStyle = color;
      ctx.globalAlpha = 0.6;
      for (let t = shift; t < steps; t += 4) {
        ctx.fillRect(
          Math.round(x0 + ((x1 - x0) * t) / steps),
          Math.round(y0 + ((y1 - y0) * t) / steps),
          1,
          1,
        );
      }
      ctx.globalAlpha = 1;
    }
    for (const id of civ.systems) {
      const star = findBody(world, id);
      if (!star) continue;
      const [sx, sy] = camera.toScreen(star.x, star.y);
      drawRing(ctx, sx, sy, currentRadius(star, rules) * camera.cellPx + 6, color, 16);
    }
  }
}
