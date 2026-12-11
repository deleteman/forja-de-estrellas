// Lunas en la vista de sistema (fase 10, anexo 1 § 2): puntos que giran alrededor de su planeta.
// Con el zoom de systemZoom.ts se agrandan y se separan, y desde MOON_TAP_ZOOM se tocan como un
// planeta más. Una luna con océano confirmado lleva un punto azul y una con vida, un anillo verde
// fino. Puro salvo `paintMoons`, que dibuja con el Painter (igual en Canvas y Pixi).
import type { Rules } from '../rules/config';
import { MOONS } from '../rules/moons';
import { moonsOf } from '../sim/moons';
import { findPlanet, type Planet } from '../sim/planets';
import type { World } from '../sim/state';
import { MOON_DETAIL_PX, drawMoonDetail, moonDisc } from './moonLook';
import type { Painter, PixelCtx } from './painter';
import { occludersFor, shadePlanet, type Light, type Occluder } from './planetShading';
import { paintRing } from './starLayer';
import {
  distanceForRadius,
  planetPosition,
  planetPx,
  type SystemFrame,
} from './systemGeometry';
import { bodyScale } from './systemZoom';

/** Desde este zoom las lunas se tocan (toque corto: ficha; doble: superficie). */
export const MOON_TAP_ZOOM = 3;
/** Zoom al que lleva tocar una luna en la ficha de su planeta. */
export const MOON_FOCUS_ZOOM = 5;
/** Lado de una luna por cada aumento del zoom (a ×4, 5 px; a ×10, 12 px). La grande, × BIG_MOON. */
export const MOON_PX_PER_ZOOM = 1.2;
export const BIG_MOON = 1.5;
/** Píxeles libres entre una órbita de luna y la siguiente por cada aumento del zoom. */
export const MOON_GAP_PER_ZOOM = 0.8;
/** Vueltas por segundo de la luna más cercana (las de fuera, más despacio: 1 / (i + 1)^1,5). */
export const MOON_TURNS_PER_SECOND = 0.35;

const LIFE_RING = '#5aff7a';
const OCEAN_DOT = '#3a9aff';
/** Luz de la base sobre el hielo (moon.base), abajo a la izquierda de la luna. */
export const BASE_DOT = '#ffb347';
const MOON_ORBIT = '#2a3050';
const SELECTED = '#ffd65a';

export function moonsTappable(zoom: number): boolean {
  return zoom >= MOON_TAP_ZOOM;
}

/** Hueco entre órbitas de luna en píxeles, que crece con el zoom (1 sin zoom). */
export function moonGapPx(zoom: number): number {
  return Math.max(1, Math.round(Math.max(1, zoom) * MOON_GAP_PER_ZOOM));
}

/** Lado del punto de una luna: crece con el zoom igual que los cuerpos; la grande, más. */
export function moonPx(zoom: number, big = false): number {
  const side = Math.max(1, Math.round(bodyScale(zoom) * MOON_PX_PER_ZOOM));
  return big ? Math.max(side + 1, Math.round(side * BIG_MOON)) : side;
}

/** Radio en píxeles de la órbita de la luna número `i` alrededor de un planeta de radio `r`. */
export function moonRingPx(i: number, r: number, zoom: number, size = moonPx(zoom)): number {
  // `size`: la luna más gorda de ese planeta (cada anillo le deja sitio).
  return r + 1 + size + i * (moonGapPx(zoom) + size);
}

/** Un disco de lado `px` (cuadrado hasta 3 px; desde 4, sin las esquinas). */
function paintDot(p: Painter, x: number, y: number, px: number, color: string): void {
  if (px < 4) {
    p.rect(x, y, px, px, color);
    return;
  }
  const r = px / 2;
  for (let j = 0; j < px; j++) {
    const dy = j + 0.5 - r;
    const half = Math.sqrt(Math.max(0, r * r - dy * dy));
    const x0 = Math.round(r - half);
    const w = Math.round(r + half) - x0;
    if (w > 0) p.rect(x + x0, y + j, w, 1, color);
  }
}

export function moonColor(type: string): string {
  return MOONS.types[type]?.color ?? '#d0d0d0';
}

/** Píxeles de margen alrededor del planeta y de sus órbitas de luna al soltar una luna. */
export const MOON_DROP_SLACK = 3;

/**
 * Dónde cae una luna arrastrada con Empujar: sobre su planeta (choque), entre sus lunas (se queda
 * como estaba) o fuera, en una órbita de la estrella a `distanceAU` (deja de ser luna).
 */
export type MoonDrop =
  | { kind: 'planet' }
  | { kind: 'stay' }
  | { kind: 'orbit'; distanceAU: number };

export function moonDrop(
  x: number,
  y: number,
  planet: { x: number; y: number; r: number },
  ringPx: number,
  f: SystemFrame,
  rules: Rules,
): MoonDrop {
  const d = Math.hypot(x - planet.x, y - planet.y);
  if (d <= planet.r + MOON_DROP_SLACK) return { kind: 'planet' };
  if (d <= ringPx + MOON_DROP_SLACK) return { kind: 'stay' };
  return { kind: 'orbit', distanceAU: distanceForRadius(Math.hypot(x - f.cx, y - f.cy), f, rules) };
}

export interface PlacedMoon {
  moon: Planet;
  x: number;
  y: number;
  /** Lado del punto. */
  px: number;
  ring: number;
}

/** Una luna de cerca: disco, detalles de su tipo, cara de noche y la sombra de su planeta. */
function paintCloseMoon(ctx: PixelCtx, m: PlacedMoon, shade: MoonShade): void {
  const cx = Math.round(m.x);
  const cy = Math.round(m.y);
  const r = Math.floor(m.px / 2);
  moonDisc(ctx, cx, cy, r, moonColor(m.moon.type));
  drawMoonDetail(ctx, m.moon, cx, cy, r, shade.clock);
  const self: Occluder = { x: cx, y: cy, r };
  shadePlanet(
    ctx,
    cx,
    cy,
    r,
    shade.light,
    occludersFor(self, [self, shade.host], shade.light),
    shade.color,
  );
}

/**
 * Dónde se ve un planeta o una luna en la vista de sistema, y su radio: lo que llega a un cuerpo
 * (cometa, asteroide) apunta aquí, nunca a `planetPosition` a secas.
 */
export function bodyOnScreen(
  world: World,
  p: Planet,
  orbitClock: number,
  f: SystemFrame,
  rules: Rules,
): { x: number; y: number; r: number } | null {
  if (p.hostPlanetId === undefined) {
    const [x, y] = planetPosition(p, orbitClock, f, rules);
    return { x, y, r: planetPx(p, f) };
  }
  const host = findPlanet(world, p.hostPlanetId);
  if (!host) return null;
  const [sx, sy] = planetPosition(host, orbitClock, f, rules);
  const placed = placeMoons(
    moonsOf(world, host.id),
    sx,
    sy,
    planetPx(host, f),
    f.zoom ?? 1,
    orbitClock,
  );
  const m = placed.find((q) => q.moon.id === p.id);
  return m ? { x: m.x, y: m.y, r: Math.max(1, m.px / 2) } : null;
}

/** Dónde se ve cada luna (ya ordenadas de dentro afuera) de un planeta en (sx, sy). */
export function placeMoons(
  moons: readonly Planet[],
  sx: number,
  sy: number,
  r: number,
  zoom: number,
  orbitClock: number,
): PlacedMoon[] {
  const widest = moonPx(
    zoom,
    moons.some((m) => m.moon?.big === true),
  );
  return moons.map((moon, i) => {
    const px = moonPx(zoom, moon.moon?.big === true);
    const ring = moonRingPx(i, r, zoom, widest);
    const a = moon.angle + orbitClock * MOON_TURNS_PER_SECOND * Math.pow(i + 1, -1.5) * Math.PI * 2;
    return { moon, x: sx + Math.cos(a) * ring, y: sy + Math.sin(a) * ring, px, ring };
  });
}

/** Luz de la estrella y disco de su planeta (que puede eclipsarlas), para las lunas de cerca. */
export interface MoonShade {
  light: Light;
  host: Occluder;
  color: string;
  clock: number;
}

/** Pinta las lunas de un planeta: su órbita tenue si se tocan, el punto, y vida, océano y elegida. */
export function paintMoons(
  p: Painter,
  placed: readonly PlacedMoon[],
  sx: number,
  sy: number,
  zoom: number,
  selectedId: number | null,
  shade?: MoonShade,
): void {
  const tappable = moonsTappable(zoom);
  for (const m of placed) {
    if (tappable) paintRing(p, sx, sy, m.ring, MOON_ORBIT, 24);
  }
  for (const m of placed) {
    const half = Math.floor(m.px / 2);
    const x = Math.round(m.x) - half;
    const y = Math.round(m.y) - half;
    if (shade && m.px >= MOON_DETAIL_PX) paintCloseMoon(p.pixels(), m, shade);
    else paintDot(p, x, y, m.px, moonColor(m.moon.type));
    if (m.moon.life) paintRing(p, m.x, m.y, m.px / 2 + 2, LIFE_RING, 12);
    if (m.moon.moon?.oceanFound) p.rect(x + m.px, y - 1, 1, 1, OCEAN_DOT);
    if (m.moon.moon?.base) p.rect(x - 1, y + m.px, 1, 1, BASE_DOT);
    if (m.moon.id === selectedId) paintRing(p, m.x, m.y, m.px / 2 + 3, SELECTED, 12);
  }
}
