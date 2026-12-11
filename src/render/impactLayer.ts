// Lo que se ve de los choques entre planetas en la vista de sistema: el viaje del planeta lanzado,
// el destello del impacto y el desenlace de cada resultado; y lo que queda para siempre: los
// cinturones de asteroides y los anillos. Solo dibuja: la simulación está en sim/impacts.ts.
import type { Rules } from '../rules/config';
import { impactProgress } from '../sim/impacts';
import { findPlanet, type Belt, type Impact, type Planet } from '../sim/planets';
import type { World } from '../sim/state';
import { drawPlanet } from './planetLook';
import {
  planetAngle,
  planetPosition,
  planetPx,
  radiusForDistance,
  type SystemFrame,
} from './systemGeometry';
import { bodyOnScreen } from './moonView';
import type { PixelCtx } from './painter';

const BELT_DOTS = 90;

/** Cuántos puntos del cinturón se ven con lo que le queda (`belt.left`, 1 lleno). */
export function beltDots(left: number | undefined): number {
  return Math.ceil(BELT_DOTS * Math.max(0, Math.min(1, left ?? 1)));
}
const RING_DOTS = 28;

/** Lo mínimo para situar algo en una órbita (un planeta o lo que queda de él). */
function orbitPoint(distance: number, angle: number): Planet {
  return { distance, angle } as Planet;
}

/** Ángulo intermedio por el camino corto. */
function lerpAngle(a: number, b: number, k: number): number {
  const d = Math.atan2(Math.sin(b - a), Math.cos(b - a));
  return a + d * k;
}

function dot(ctx: PixelCtx, x: number, y: number, color: string): void {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
}

/** ¿Este planeta va de camino a chocar? (se dibuja en su viaje, no en su órbita). */
export function isTravelling(world: World, p: Planet): boolean {
  return world.impacts.some((i) => i.outcome === null && i.strikerId === p.id);
}

/** Cinturón de asteroides: puntitos repartidos por su órbita, que giran despacio. */
export function drawBelts(
  ctx: PixelCtx,
  belts: Belt[],
  orbitClock: number,
  f: SystemFrame,
  rules: Rules,
): void {
  for (const b of belts) {
    const r = radiusForDistance(b.distance, f, rules);
    const spin = planetAngle(orbitPoint(b.distance, 0), orbitClock, f, rules);
    const metal = b.bars.iron > b.bars.rock;
    // Cada impacto en un planeta lo vacía (sim/natural/beltImpact.ts): se apagan puntos repartidos
    // por todo el anillo (BELT_DOTS es primo con 37), así se ve más claro y no con un hueco.
    const dots = beltDots(b.left);
    for (let i = 0; i < BELT_DOTS; i++) {
      if ((i * 37) % BELT_DOTS >= dots) continue;
      const a = (i / BELT_DOTS) * Math.PI * 2 + spin + ((i * 13) % 7) * 0.01;
      const rr = r + (((i * 37) % 5) - 2) * 0.8;
      dot(
        ctx,
        f.cx + Math.cos(a) * rr,
        f.cy + Math.sin(a) * rr,
        i % 3 ? (metal ? '#a8acb8' : '#8a7458') : '#c8b090',
      );
    }
  }
}

/** Desde este radio de planeta los anillos son bandas continuas (de cerca) y no puntos. */
export const RING_BANDS_FROM_R = 6;

/**
 * Bandas de los anillos de cerca, en radios del planeta: de dentro afuera, con un hueco oscuro
 * entre la segunda y la tercera (como la división de Cassini).
 */
export const RING_BANDS: ReadonlyArray<{ from: number; to: number; color: string; alpha: number }> =
  [
    { from: 1.3, to: 1.5, color: '#8a7c64', alpha: 0.55 },
    { from: 1.5, to: 1.78, color: '#d8c8a0', alpha: 0.9 },
    { from: 1.86, to: 2.1, color: '#b0a080', alpha: 0.75 },
  ];
/** Aplastamiento de la elipse de los anillos (alto / ancho). */
export const RING_TILT = 0.35;

/** Los tramos [x, ancho] de una fila `dy` del anillo elíptico entre los radios a y b (en x). */
export function ringSpans(
  dy: number,
  a: number,
  b: number,
  tilt = RING_TILT,
): Array<[number, number]> {
  const half = (rx: number) => {
    const ry = rx * tilt;
    return Math.abs(dy) >= ry ? -1 : rx * Math.sqrt(1 - (dy / ry) * (dy / ry));
  };
  const xo = half(b);
  if (xo < 0) return [];
  const xi = half(a);
  if (xi < 0) return [[-xo, 2 * xo]];
  return [
    [-xo, xo - xi],
    [xi, xo - xi],
  ];
}

/**
 * Anillos de cerca: cada banda fila a fila; la mitad de detrás (arriba) no pasa por delante del
 * disco del planeta.
 */
function drawRingBands(ctx: PixelCtx, sx: number, sy: number, r: number): void {
  const cx = Math.round(sx);
  const cy = Math.round(sy);
  const alpha = ctx.globalAlpha;
  const top = Math.ceil(RING_BANDS[RING_BANDS.length - 1]!.to * r * RING_TILT);
  for (const band of RING_BANDS) {
    ctx.fillStyle = band.color;
    ctx.globalAlpha = alpha * band.alpha;
    for (let dy = -top; dy <= top; dy++) {
      for (const [x0, w] of ringSpans(dy + 0.5, band.from * r, band.to * r)) {
        const a = Math.round(x0);
        const b = Math.round(x0 + w);
        // Detrás del planeta (la mitad de arriba) se corta donde está su disco [-pw, pw].
        const pw = dy < 0 ? Math.floor(Math.sqrt(Math.max(0, r * r - dy * dy + r * 0.5))) : -1;
        if (pw >= 0 && a <= pw && b > -pw) {
          if (a < -pw) ctx.fillRect(cx + a, cy + dy, -pw - a, 1);
          if (b > pw + 1) ctx.fillRect(cx + pw + 1, cy + dy, b - pw - 1, 1);
          continue;
        }
        if (b > a) ctx.fillRect(cx + a, cy + dy, b - a, 1);
      }
    }
  }
  ctx.globalAlpha = alpha;
}

/** Anillos de un gigante: una elipse de puntos (la mitad de detrás no tapa al planeta). */
export function drawRings(ctx: PixelCtx, sx: number, sy: number, r: number, grow = 1): void {
  if (grow === 1 && r >= RING_BANDS_FROM_R) {
    drawRingBands(ctx, sx, sy, r);
    return;
  }
  const rx = (r + 4) * grow;
  const ry = rx * 0.35;
  for (let i = 0; i < RING_DOTS; i++) {
    const a = (i / RING_DOTS) * Math.PI * 2;
    const x = sx + Math.cos(a) * rx;
    const y = sy + Math.sin(a) * ry;
    if (Math.sin(a) < 0 && Math.abs(x - sx) < r) continue;
    dot(ctx, x, y, i % 2 ? '#d8c8a0' : '#a89878');
  }
}

/** Partículas en círculo alrededor de un punto. */
function swirl(
  ctx: PixelCtx,
  x: number,
  y: number,
  radius: number,
  n: number,
  spin: number,
  colors: readonly string[],
): void {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + spin;
    dot(ctx, x + Math.cos(a) * radius, y + Math.sin(a) * radius, colors[i % colors.length]!);
  }
}

/** Un choque: viaje, destello y desenlace según el resultado. */
export function drawImpact(
  ctx: PixelCtx,
  world: World,
  impact: Impact,
  orbitClock: number,
  clock: number,
  f: SystemFrame,
  rules: Rules,
): void {
  const { travel, aftermath } = impactProgress(impact, rules);
  const target = findPlanet(world, impact.targetId);
  const targetPoint = target ?? orbitPoint(impact.toDistance, impact.targetAngle);
  const [tx, ty] = planetPosition(targetPoint, orbitClock, f, rules);
  const tr = target ? planetPx(target, f) : Math.round(2 * (f.bodyScale ?? 1));

  if (aftermath === null) {
    // El viaje: acelera hacia el otro planeta, dejando una estela.
    const striker = findPlanet(world, impact.strikerId);
    if (!striker) return;
    // Una luna cae en línea recta desde donde se ve girando (bodyOnScreen) hasta su planeta.
    const from = striker.hostPlanetId !== undefined && bodyOnScreen(world, striker, orbitClock, f, rules);
    // Un planeta sale de donde se veía (con su giro recordado), no del ángulo puro.
    const a0 = planetAngle(striker, orbitClock, f, rules);
    const a1 = Math.atan2(ty - f.cy, tx - f.cx);
    const r0 = radiusForDistance(impact.fromDistance, f, rules);
    const r1 = Math.hypot(tx - f.cx, ty - f.cy);
    const at = (k: number): [number, number] => {
      if (from) return [from.x + (tx - from.x) * k, from.y + (ty - from.y) * k];
      const a = lerpAngle(a0, a1, k);
      const r = r0 + (r1 - r0) * k;
      return [f.cx + Math.cos(a) * r, f.cy + Math.sin(a) * r];
    };
    const k = travel * travel;
    for (let i = 1; i <= 6; i++) {
      const [x, y] = at(Math.max(0, k - i * 0.04));
      ctx.globalAlpha = 0.6 - i * 0.08;
      dot(ctx, x, y, '#ffd65a');
    }
    ctx.globalAlpha = 1;
    const [sx, sy] = at(k);
    drawPlanet(ctx, striker, sx, sy, from ? from.r : planetPx(striker, f), clock);
    return;
  }

  // El destello del impacto, común a todos.
  if (aftermath < 0.25) {
    const k = aftermath / 0.25;
    ctx.globalAlpha = 1 - k;
    swirl(ctx, tx, ty, tr + 2 + k * 12, 24, 0, ['#ffffff', '#ffd65a']);
    ctx.globalAlpha = 1;
  }
  const fade = 1 - aftermath;
  ctx.globalAlpha = Math.max(0, fade);
  switch (impact.outcome) {
    case 'moon':
      // Los escombros giran y se van juntando en la luna.
      swirl(ctx, tx, ty, tr + 2 + 10 * fade, 14, clock * 4, ['#d0d0d0', '#8a7458', '#ff7a4a']);
      break;
    case 'merge':
      swirl(ctx, tx, ty, tr + 1 + 3 * fade, 18, clock * 2, ['#ffffff', '#ffb060']);
      break;
    case 'belt': {
      // Los pedazos salen disparados a lo largo de la órbita.
      const a = Math.atan2(ty - f.cy, tx - f.cx);
      const r = Math.hypot(tx - f.cx, ty - f.cy);
      for (let i = 0; i < 30; i++) {
        const spread = (i / 30 - 0.5) * aftermath * Math.PI * 1.6;
        const rr = r + (((i * 7) % 5) - 2) * 1.5 * aftermath;
        dot(ctx, f.cx + Math.cos(a + spread) * rr, f.cy + Math.sin(a + spread) * rr, '#c8b090');
      }
      break;
    }
    case 'water':
      // El hielo cae sobre el planeta.
      swirl(ctx, tx, ty, tr + 12 * fade, 12, -clock * 3, ['#7ab8ff', '#cfe8ff']);
      break;
    case 'rings':
      ctx.globalAlpha = 1;
      if (target) drawRings(ctx, tx, ty, tr, 0.4 + 0.6 * aftermath);
      break;
    case 'swallow':
      swirl(ctx, tx, ty, tr + 2 + 4 * aftermath, 20, 0, ['#ffd65a', '#ff8a4a']);
      break;
    case 'moon_crash':
      // La luna se rompe contra el planeta: roca al rojo que salta y vuelve a caer.
      swirl(ctx, tx, ty, tr + 2 + 8 * Math.sin(aftermath * Math.PI), 16, clock * 3, [
        '#b8b8b4',
        '#ff7a4a',
        '#ffd65a',
      ]);
      break;
    case 'strip':
      // La roca sale despedida y deja el núcleo de hierro al rojo.
      swirl(ctx, tx, ty, tr + 2 + 12 * aftermath, 18, clock * 3, ['#8a7458', '#c8b090', '#ff7a4a']);
      break;
    case 'giant_merge':
      swirl(ctx, tx, ty, tr + 2 + 5 * fade, 24, clock * 2, ['#ffffff', '#e0b070']);
      break;
    case 'brown_dwarf':
      // Tanto gas junto se enciende a medias: un brillo rojizo que crece.
      swirl(ctx, tx, ty, tr + 3 + 8 * aftermath, 26, clock * 4, ['#a0522d', '#ff7a4a', '#ffd0a0']);
      break;
    case 'eject': {
      // El pequeño sale disparado hacia fuera del sistema.
      const a = Math.atan2(ty - f.cy, tx - f.cx);
      for (let i = 0; i < 8; i++) {
        const d = tr + 4 + aftermath * 60 - i * 3;
        if (d > tr)
          dot(ctx, tx + Math.cos(a) * d, ty + Math.sin(a) * d, i === 0 ? '#ffffff' : '#ffd65a');
      }
      break;
    }
  }
  ctx.globalAlpha = 1;
}
