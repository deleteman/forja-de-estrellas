// Regla: toca dos cuerpos (estrellas, planetas sueltos, agujeros) y se ve la distancia entre ellos
// en años luz; un tercer toque empieza otra medida. Tocar el vacío lleva al cuerpo más cercano a
// RULER_SNAP_PX del dedo (como el minimapa); si no hay ninguno, no marca nada. Entre dos estrellas
// del mismo sistema da su separación en UA. No toca la simulación ni se guarda.
import type { Rules } from '../../rules/config';
import { lightYearsBetween, memberSeparationAU } from '../../rules/distance';
import { drawText, measureText } from '../../render/font';
import { formatAU, formatLightYears } from '../../render/format';
import { VIEW_H, VIEW_W } from '../../render/screen';
import { visibleSpan } from '../../render/civLayer';
import { drawRing } from '../../render/starLayer';
import { currentRadius, type Body } from '../../sim/bodies';
import { memberOf, sameSystem, systemOf } from '../../sim/starSystems';
import { findBody, type World } from '../../sim/world';
import type { Power } from './types';

/** Píxeles de pantalla alrededor del dedo en los que el imán busca un cuerpo. */
export const RULER_SNAP_PX = 16;

const LINE = '#7af0ff';
const LABEL_BG = '#0b1020';

/** La medida en curso: el origen y, cuando ya se tocó, el destino. */
export interface Measure {
  from: number | null;
  to: number | null;
}

const measure: Measure = { from: null, to: null };

/** Estado de la medida (para las pruebas y para borrar). */
export function rulerMeasure(): Measure {
  return measure;
}

export function clearRuler(): void {
  measure.from = null;
  measure.to = null;
}

/** Un toque sobre un cuerpo: marca el origen, después el destino, y el tercero empieza otra. */
export function markBody(m: Measure, id: number): void {
  if (m.from === null || m.to !== null) {
    m.from = id;
    m.to = null;
  } else if (id !== m.from) {
    m.to = id;
  }
}

/** El cuerpo más cercano a (x, y) a `reach` celdas como mucho, o null. */
export function snapBody(world: World, x: number, y: number, reach: number): Body | null {
  let best: Body | null = null;
  let bestD = reach;
  for (const b of world.bodies) {
    const d = Math.hypot(b.x - x, b.y - y);
    if (d <= bestD) {
      bestD = d;
      best = b;
    }
  }
  return best;
}

/** Los dos cuerpos de la medida si siguen existiendo; si uno desaparece, la medida se borra. */
export function measuredBodies(world: World, m: Measure): { from: Body | null; to: Body | null } {
  const from = m.from === null ? null : (findBody(world, m.from) ?? null);
  const to = m.to === null ? null : (findBody(world, m.to) ?? null);
  if ((m.from !== null && !from) || (m.to !== null && !to)) {
    m.from = null;
    m.to = null;
    return { from: null, to: null };
  }
  return { from, to };
}

/** La cifra de la medida: en UA si son del mismo sistema, si no en años luz. */
export function distanceText(world: World, rules: Rules, a: Body, b: Body): string {
  if (sameSystem(a, b)) {
    const sys = systemOf(world, a);
    const ma = sys && memberOf(sys, a.id);
    const mb = sys && memberOf(sys, b.id);
    if (ma && mb) return formatAU(memberSeparationAU(ma, mb));
  }
  return formatLightYears(lightYearsBetween(a.x, a.y, b.x, b.y, rules));
}

export const ruler: Power = {
  id: 'ruler',
  label: 'Regla',
  icon: 'ruler',
  category: 'info',
  tapBody(env, body) {
    markBody(measure, body.id);
    if (measure.to === null) env.notify('Ahora toca el otro cuerpo');
  },
  tapEmpty(env, x, y) {
    const body = snapBody(env.world, x, y, RULER_SNAP_PX / env.cellPx());
    if (body) ruler.tapBody!(env, body);
    else env.notify('Toca una estrella, un planeta o un agujero');
  },
  draw({ ctx, camera, env, timeSec }) {
    const { from, to } = measuredBodies(env.world, measure);
    if (!from) return;
    const [ax, ay] = camera.toScreen(from.x, from.y);
    const pulse = Math.sin(timeSec * 6);
    drawRing(ctx, ax, ay, currentRadius(from, env.rules) * camera.cellPx + 4 + pulse, LINE);
    if (!to) return;
    const [bx, by] = camera.toScreen(to.x, to.y);
    drawRing(ctx, bx, by, currentRadius(to, env.rules) * camera.cellPx + 4 + pulse, LINE);
    // Línea punteada, solo el tramo que se ve (un camino largo con zoom no pinta fuera).
    const seen = visibleSpan(ax, ay, bx, by, VIEW_W, VIEW_H, 2);
    const len = Math.hypot(bx - ax, by - ay);
    if (seen && len > 0) {
      ctx.fillStyle = LINE;
      const first = Math.ceil((seen[0] * len) / 3);
      const last = Math.floor((seen[1] * len) / 3);
      for (let i = first; i <= last; i++) {
        const t = (i * 3) / len;
        ctx.fillRect(Math.round(ax + (bx - ax) * t), Math.round(ay + (by - ay) * t), 1, 1);
      }
    }
    const text = distanceText(env.world, env.rules, from, to);
    const w = measureText(text, 1);
    const mx = Math.round(Math.min(Math.max((ax + bx) / 2, w / 2 + 2), VIEW_W - w / 2 - 2));
    const my = Math.round(Math.min(Math.max((ay + by) / 2 - 2, 2), VIEW_H - 8));
    ctx.fillStyle = LABEL_BG;
    ctx.fillRect(mx - Math.ceil(w / 2) - 2, my - 2, w + 4, 9);
    drawText(ctx, text, mx, my, LINE, 1, 'center');
  },
};
