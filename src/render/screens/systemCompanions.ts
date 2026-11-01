// Las compañeras en la vista de sistema: la pareja cerrada baila en el centro, las lejanas son
// puntos brillantes en el borde (tocarlas lleva a su sistema) y las órbitas inestables se pintan
// en rojo (zona prohibida).
import type { Rules } from '../../rules/config';
import { isClosePair, systemLabel, type OrbitLimits } from '../../rules/multiples';
import { displayName, type Body } from '../../sim/bodies';
import { findBody, type World } from '../../sim/state';
import {
  coreOf,
  hasCloseCore,
  orbitLimits,
  partnerOf,
  primaryOf,
  systemOf,
} from '../../sim/starSystems';
import { drawText } from '../font';
import { drawRing, starLook } from '../starLayer';
import { radiusForDistance, type SystemFrame } from '../systemGeometry';
import { VIEW_H, VIEW_W } from '../screen';
import { MIN_BUTTON, THEME, fitLabel, type UiFrame } from '../ui/widgets';

/** Lo que la vista de sistema enseña de las compañeras de su estrella. */
export interface CompanionView {
  /** La otra estrella de una pareja cerrada (baila con la del centro). */
  partner: Body | null;
  /** Compañeras lejanas y su dirección en el mapa (radianes). */
  far: Array<{ body: Body; angle: number }>;
  limits: OrbitLimits;
  /** Líneas para la columna de datos: «Estrella doble», «planetas de las dos». */
  lines: string[];
}

/** En una pareja cerrada la vista es la de la mayor (los planetas son suyos). */
export function systemViewHost(world: World, rules: Rules, body: Body): Body {
  const sys = systemOf(world, body);
  if (!sys || !hasCloseCore(sys, rules)) return body;
  const inCore = coreOf(sys).some((m) => m.id === body.id);
  return inCore ? (primaryOf(world, sys) ?? body) : body;
}

export function companionView(world: World, rules: Rules, host: Body): CompanionView {
  const sys = systemOf(world, host);
  const limits = orbitLimits(world, rules, host);
  if (!sys) return { partner: null, far: [], limits, lines: [] };
  const close = hasCloseCore(sys, rules) && coreOf(sys).some((m) => m.id === host.id);
  const partner = close ? (partnerOf(world, sys, host.id) ?? null) : null;
  const far = sys.members
    .filter((m) => m.id !== host.id && m.id !== partner?.id)
    .map((m) => findBody(world, m.id))
    .filter((b): b is Body => !!b)
    .map((body) => ({ body, angle: Math.atan2(body.y - host.y, body.x - host.x) }));
  const lines = [systemLabel(sys.members.length)];
  if (partner) lines.push('planetas de las dos');
  else if (coreOf(sys).length === 2 && !isClosePair(coreOf(sys)[0]!.sepAU, rules)) {
    lines.push('pareja abierta');
  }
  return { partner, far, limits, lines };
}

/** Desplazamiento en píxeles de la estrella del centro y de su pareja cerrada, que bailan. */
export function pairOffsets(host: Body, partner: Body, clock: number): [number, number, number, number] {
  const total = host.mass + partner.mass || 1;
  const sep = 7;
  const a = clock * 1.5;
  const rh = (sep * partner.mass) / total;
  const rp = (sep * host.mass) / total;
  return [Math.cos(a) * rh, Math.sin(a) * rh, -Math.cos(a) * rp, -Math.sin(a) * rp];
}

/** Zona prohibida en rojo: dentro del mínimo (pareja cerrada) y fuera del máximo. */
export function drawForbidden(
  ctx: CanvasRenderingContext2D,
  limits: OrbitLimits,
  f: SystemFrame,
  rules: Rules,
): void {
  const band = (r0: number, r1: number) => {
    if (r1 <= r0) return;
    ctx.globalAlpha = 0.07;
    ctx.fillStyle = THEME.warn;
    ctx.beginPath();
    ctx.arc(f.cx, f.cy, r1, 0, Math.PI * 2);
    ctx.arc(f.cx, f.cy, r0, 0, Math.PI * 2, true);
    ctx.fill();
    ctx.globalAlpha = 1;
  };
  if (limits.minAU > 0) {
    const r = radiusForDistance(limits.minAU, f, rules);
    band(f.rMin, r);
    drawRing(ctx, f.cx, f.cy, r, THEME.warn, 30);
  }
  if (Number.isFinite(limits.maxAU)) {
    const r = Math.max(f.rMin, radiusForDistance(limits.maxAU, f, rules));
    band(r, f.rMax + 6);
    drawRing(ctx, f.cx, f.cy, r, THEME.warn, 30);
  }
}

/** Las compañeras lejanas, en el borde y en su dirección; tocarlas abre su sistema. */
export function drawFarCompanions(
  ctx: CanvasRenderingContext2D,
  ui: UiFrame,
  view: CompanionView,
  f: SystemFrame,
  clock: number,
  onOpen: (body: Body) => void,
): void {
  const r = f.rMax + 10;
  for (const { body, angle } of view.far) {
    // En el borde, en su dirección, pero sin salirse ni meterse bajo las barras.
    const x = Math.round(Math.min(VIEW_W - 60, Math.max(30, f.cx + Math.cos(angle) * r)));
    const y = Math.round(
      Math.min(VIEW_H - MIN_BUTTON - 38, Math.max(44, f.cy + Math.sin(angle) * r)),
    );
    const pulse = 1 + Math.round((Math.sin(clock * 3 + body.id) + 1) / 2);
    ctx.fillStyle = starLook(body.type).color;
    ctx.fillRect(x - pulse, y - pulse, pulse * 2 + 1, pulse * 2 + 1);
    drawText(ctx, fitLabel([displayName(body)], 56), x, y + 5, THEME.dim, 1, 'center');
    ui.draggable({ x: x - 10, y: y - 10, w: 20, h: 20, id: `system:companion:${body.id}`, onTap: () => onOpen(body) });
  }
}
