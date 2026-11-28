// Choque de estrellas visible (evento `merge`), en segundos reales, también en pausa. Las dos se
// acercan en espiral, salta un fogonazo con una cáscara de gas que se abre en anillo y la nueva
// aparece en medio hinchada y más brillante y se encoge a su tamaño con el color de su tipo. Si
// cambia su destino, un destello aparte. `accretion` y `swallow` son la versión pequeña: un chorro
// del cuerpo comido al que come (el de tidalStream). Cada tipo de choque es una entrada de
// MERGE_KINDS. Números en rules.json `collisions.mergeFx`. Las cuentas son puras (mergeFrame).
import type { Rules } from '../../rules/config';
import { starRadius } from '../../rules/stars';
import type { SimEvent } from '../../sim/events';
import type { Camera } from '../camera';
import type { Painter } from '../painter';
import { starLook } from '../starColors';
import type { EffectAt, EffectHost, EffectModule } from './types';

type MergeFxData = Rules['collisions']['mergeFx'];

/** Una de las dos estrellas de antes: dónde empieza respecto al centro, su color y radio (celdas). */
export interface MergePart {
  dx: number;
  dy: number;
  color: string;
  radius: number;
}

export interface MergeSpec {
  /** La estrella nueva (se oculta en el mapa mientras dura el efecto). */
  id: number;
  x: number;
  y: number;
  parts: readonly MergePart[];
  color: string;
  /** Radio final (celdas): el de la estrella nueva. */
  radius: number;
  fateChanged: boolean;
  fx: MergeFxData;
}

/** Lo que se ve en un momento: las dos que giran, o la nueva con su radio y su brillo. */
export interface MergeFrame {
  stars: Array<{ x: number; y: number; radius: number; color: string }>;
  merged: { radius: number; light: number } | null;
}

const SHELL_COLORS = ['#fff6d0', '#ffb060', '#ff7a4a'];
const FATE_COLORS = ['#c0a0ff', '#ffffff'];

export function mergeSeconds(m: Pick<MergeSpec, 'fx'>): number {
  return m.fx.spiralSeconds + m.fx.swellSeconds;
}

/** El efecto a los `t` segundos de empezar. */
export function mergeFrame(m: MergeSpec, t: number): MergeFrame {
  const { spiralSeconds, swellSeconds, swell, brightness, turns } = m.fx;
  if (t < spiralSeconds) {
    const k = Math.max(0, t / spiralSeconds);
    const close = Math.pow(1 - k, 1.2);
    const turn = turns * 2 * Math.PI * Math.pow(k, 1.5);
    const stars = m.parts.map((p) => {
      const a = Math.atan2(p.dy, p.dx) + turn;
      const r = Math.hypot(p.dx, p.dy) * close;
      return {
        x: m.x + Math.cos(a) * r,
        y: m.y + Math.sin(a) * r,
        radius: p.radius,
        color: p.color,
      };
    });
    return { stars, merged: null };
  }
  const u = Math.min(1, (t - spiralSeconds) / swellSeconds);
  // Se encoge deprisa al principio y se posa despacio en su tamaño.
  const left = Math.pow(1 - u, 2);
  return {
    stars: [],
    merged: { radius: m.radius * (1 + (swell - 1) * left), light: 1 + (brightness - 1) * left },
  };
}

/** Separa las dos de antes al menos `startCells` (se tocan: si no, la espiral no se vería). */
export function mergeParts(e: SimEvent, rules: Rules): MergePart[] {
  // Un evento sin las dos de antes (de una partida vieja): dos iguales, una a cada lado.
  const half = { x: e.x, y: e.y, mass: (Number(e.mass) || 2) / 2, starType: e.starType };
  const parts = Array.isArray(e.parts) ? (e.parts as Array<Record<string, unknown>>) : [half, half];
  const x = Number(e.x);
  const y = Number(e.y);
  const min = rules.collisions.mergeFx.startCells / 2;
  return parts.map((p, i) => {
    let dx = Number(p.x) - x;
    let dy = Number(p.y) - y;
    const d = Math.hypot(dx, dy);
    if (!Number.isFinite(d) || d < 1e-6) {
      dx = i === 0 ? -min : min;
      dy = 0;
    } else if (d < min) {
      dx = (dx / d) * min;
      dy = (dy / d) * min;
    }
    return {
      dx,
      dy,
      color: starLook(String(p.starType ?? '')).color,
      radius: starRadius(Number(p.mass) || 1, rules),
    };
  });
}

export function mergeSpecOf(at: EffectAt, e: SimEvent, rules: Rules): MergeSpec {
  return {
    id: Number(e.id),
    x: at.x,
    y: at.y,
    parts: mergeParts(e, rules),
    color: starLook(String(e.starType ?? '')).color,
    radius: starRadius(at.mass, rules),
    fateChanged: e.fateChanged === true,
    fx: rules.collisions.mergeFx,
  };
}

/** El fogonazo al juntarse: destello, cáscara en anillo, chispas y, si cambia el destino, otro. */
export function mergePop(fx: EffectHost, m: MergeSpec): void {
  fx.flash('#fff6d0', 0.25, 0.45);
  fx.shake(0.3, 1);
  fx.ring({
    x: m.x,
    y: m.y,
    radius: m.fx.shellCells,
    colors: SHELL_COLORS,
    duration: m.fx.shellSeconds,
    thick: 2,
  });
  fx.burst(m.x, m.y, 24, 'merge', 0.12);
  if (m.fateChanged) {
    fx.ring({
      x: m.x,
      y: m.y,
      radius: m.fx.shellCells * 0.5,
      colors: FATE_COLORS,
      duration: m.fx.fateFlashSeconds,
      thick: 1,
    });
  }
}

/** Chorro del cuerpo comido al que come, en pequeño (el dibujo del desgarro). */
function jet(fx: EffectHost, at: EffectAt, e: SimEvent, rules: Rules): void {
  const fromX = Number(e.fromX);
  const fromY = Number(e.fromY);
  if (!Number.isFinite(fromX) || !Number.isFinite(fromY)) return;
  fx.stream({
    x: at.x,
    y: at.y,
    fromX,
    fromY,
    color: starLook(String(e.eatenType ?? '')).color,
    radius: starRadius(Number(e.eatenMass) || 1, rules) * 0.6,
    spin: Number(e.id) % 2 === 0 ? 1 : -1,
    duration: rules.collisions.mergeFx.jetSeconds,
  });
}

/** Un efecto por tipo de choque (`kind` del evento `merge`, src/sim/collisions.ts). */
export const MERGE_KINDS: Readonly<
  Record<string, (fx: EffectHost, at: EffectAt, e: SimEvent, rules: Rules) => void>
> = {
  stars: (fx, at, e, rules) => fx.merge(mergeSpecOf(at, e, rules)),
  accretion: jet,
  swallow: jet,
};

export const starMerge: EffectModule = {
  events: ['merge'],
  start(fx, at, e, rules) {
    // Sin tipo, como dos estrellas (el choque de siempre).
    (MERGE_KINDS[String(e.kind ?? 'stars')] ?? MERGE_KINDS.stars!)(fx, at, e, rules);
  },
};

export function drawStarMerge(
  p: Painter,
  camera: Pick<Camera, 'toScreen' | 'cellPx'>,
  m: MergeSpec,
  t: number,
): void {
  const f = mergeFrame(m, t);
  p.layer('glow');
  for (const s of f.stars) {
    const [sx, sy] = camera.toScreen(s.x, s.y);
    const radiusPx = Math.max(1, s.radius * camera.cellPx);
    p.star({ color: s.color, radiusPx, light: 1, haloScale: 1.2 }, Math.round(sx), Math.round(sy));
  }
  if (f.merged) {
    const [sx, sy] = camera.toScreen(m.x, m.y);
    const radiusPx = Math.max(1, f.merged.radius * camera.cellPx);
    const haloScale = Math.round((1.2 + 0.5 * (f.merged.light - 1)) * 10) / 10;
    const spec = { color: m.color, radiusPx, light: f.merged.light, haloScale };
    p.star(spec, Math.round(sx), Math.round(sy));
  }
  p.layer('base');
}
