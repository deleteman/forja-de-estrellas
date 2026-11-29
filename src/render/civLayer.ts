// Lo que se ve de las civilizaciones en la vista de región: un anillo de su color alrededor de
// cada estrella que reclaman y rutas de luz entre sus sistemas (sección 7 del GDD).
import { hasAbility } from '../rules/civs';
import type { Rules } from '../rules/config';
import { NAMES } from '../rules/names';
import { currentRadius } from '../sim/bodies';
import type { Civ } from '../sim/civ';
import { shipPosition, type Ship } from '../sim/ships';
import { findBody, type World } from '../sim/state';
import type { Camera } from './camera';
import type { Painter } from './painter';
import { VIEW_H, VIEW_W } from './screen';
import { paintRing } from './starLayer';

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
    let bestD = Math.hypot(best.x - s.x, best.y - s.y);
    for (let j = 1; j < i; j++) {
      const o = stars[j]!;
      const d = Math.hypot(o.x - s.x, o.y - s.y);
      if (d < bestD) {
        best = o;
        bestD = d;
      }
    }
    routes.push([best.id, s.id]);
  }
  return routes;
}

/**
 * La parte de un segmento de pantalla (x0, y0) → (x1, y1) que cae dentro de [−pad, w + pad] ×
 * [−pad, h + pad], como fracciones [desde, hasta] del segmento (Liang–Barsky). null si no se ve.
 */
export function visibleSpan(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  w: number,
  h: number,
  pad = 0,
): [number, number] | null {
  let t0 = 0;
  let t1 = 1;
  const dx = x1 - x0;
  const dy = y1 - y0;
  const edges: Array<[number, number]> = [
    [-dx, x0 + pad],
    [dx, w + pad - x0],
    [-dy, y0 + pad],
    [dy, h + pad - y0],
  ];
  for (const [p, q] of edges) {
    if (p === 0) {
      if (q < 0) return null;
      continue;
    }
    const r = q / p;
    if (p < 0) t0 = Math.max(t0, r);
    else t1 = Math.min(t1, r);
    if (t0 > t1) return null;
  }
  return [t0, t1];
}

/** Cómo se ven sus rutas: las de una galáctica (habilidad `fleet`), más gruesas y brillantes. */
export function routeStyle(civ: Civ, rules: Rules): { size: number; alpha: number; gap: number } {
  return hasAbility(civ.stage, 'fleet', rules)
    ? { size: 2, alpha: 0.9, gap: 3 }
    : { size: 1, alpha: 0.6, gap: 4 };
}

export function drawCivs(
  p: Painter,
  camera: Camera,
  world: World,
  rules: Rules,
  timeSec: number,
): void {
  for (const civ of world.civs) {
    const color = civColor(civ);
    const route = routeStyle(civ, rules);
    for (const [a, b] of civRoutes(world, civ)) {
      const sa = findBody(world, a)!;
      const sb = findBody(world, b)!;
      const [x0, y0] = camera.toScreen(sa.x, sa.y);
      const [x1, y1] = camera.toScreen(sb.x, sb.y);
      const steps = Math.hypot(x1 - x0, y1 - y0);
      const shift = Math.floor(timeSec * 8) % route.gap;
      const half = Math.floor(route.size / 2);
      // Solo el tramo que se ve (una galáctica tiene cientos de rutas, casi todas fuera).
      const seen = visibleSpan(x0, y0, x1, y1, VIEW_W, VIEW_H, route.size);
      if (!seen) continue;
      const first =
        shift + Math.max(0, Math.ceil((seen[0] * steps - shift) / route.gap)) * route.gap;
      const last = Math.min(steps, seen[1] * steps + route.gap);
      for (let t = first; t < last; t += route.gap) {
        p.rect(
          Math.round(x0 + ((x1 - x0) * t) / steps) - half,
          Math.round(y0 + ((y1 - y0) * t) / steps) - half,
          route.size,
          route.size,
          color,
          route.alpha,
        );
      }
    }
    for (const id of civ.systems) {
      const star = findBody(world, id);
      if (!star) continue;
      const [sx, sy] = camera.toScreen(star.x, star.y);
      const r = currentRadius(star, rules) * camera.cellPx + 6;
      if (sx + r < 0 || sy + r < 0 || sx - r > VIEW_W || sy - r > VIEW_H) continue;
      paintRing(p, sx, sy, r, color, 16);
    }
  }
  for (const ship of world.ships) {
    const civ = world.civs.find((c) => c.id === ship.civId);
    if (civ) drawShip(p, camera, world, ship, civColor(civ), timeSec);
  }
}

/** Píxeles de la nave (una cruz pequeña) y de su estela, en píxeles de pantalla. */
const SHIP_PIXELS: ReadonlyArray<[number, number]> = [
  [0, -1],
  [-1, 0],
  [0, 0],
  [1, 0],
  [0, 1],
];
/** Puntos de estela detrás de la nave, cada uno más tenue. */
const TRAIL = 6;

/**
 * Una nave interestelar (sim/ships.ts): lo recorrido en puntos tenues de su color, lo que le
 * queda en puntos más separados hasta la estrella destino, y la nave con su estela y un centro
 * blanco que parpadea.
 */
export function drawShip(
  p: Painter,
  camera: Camera,
  world: World,
  ship: Ship,
  color: string,
  timeSec: number,
): void {
  const to = findBody(world, ship.toId);
  if (!to) return;
  const at = shipPosition(world, ship);
  const [x0, y0] = camera.toScreen(ship.fromX, ship.fromY);
  const [x1, y1] = camera.toScreen(to.x, to.y);
  const [sx, sy] = camera.toScreen(at.x, at.y);
  const len = Math.hypot(x1 - x0, y1 - y0);
  if (len < 1) return;
  const ux = (x1 - x0) / len;
  const uy = (y1 - y0) / len;
  // Solo el tramo que se ve: con zoom, el camino mide decenas de miles de píxeles y una flota
  // galáctica lleva muchas naves (dibujarlo entero bajaba el mapa a 1 fps en el móvil).
  const seen = visibleSpan(x0, y0, x1, y1, VIEW_W, VIEW_H, 2);
  if (!seen) return;
  const done = len * at.t;
  // Lo que queda: puntos cada 6 px que avanzan hacia el destino.
  const shift = Math.floor(timeSec * 6) % 6;
  const start = done + 6 - shift;
  const skip = Math.max(0, Math.ceil((seen[0] * len - start) / 6));
  const end = Math.min(len, seen[1] * len + 6);
  for (let d = start + skip * 6; d < end; d += 6) {
    p.rect(Math.round(x0 + ux * d), Math.round(y0 + uy * d), 1, 1, color, 0.35);
  }
  // La nave fuera de la pantalla: ni estela ni cruz (su estela mide 12 px como mucho).
  const pad = TRAIL * 2 + 2;
  if (sx < -pad || sy < -pad || sx > VIEW_W + pad || sy > VIEW_H + pad) return;
  // Estela: los últimos píxeles recorridos, cada vez más tenues.
  for (let k = 1; k <= TRAIL; k++) {
    const d = done - k * 2;
    if (d < 0) break;
    p.rect(
      Math.round(x0 + ux * d),
      Math.round(y0 + uy * d),
      1,
      1,
      color,
      0.8 * (1 - k / (TRAIL + 1)),
    );
  }
  const cx = Math.round(sx);
  const cy = Math.round(sy);
  for (const [dx, dy] of SHIP_PIXELS) p.rect(cx + dx, cy + dy, 1, 1, color, 1);
  const blink = 0.6 + 0.4 * Math.sin(timeSec * 6 + ship.id);
  p.rect(cx, cy, 1, 1, '#ffffff', blink);
}
