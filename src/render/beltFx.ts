// En la vista de sistema, lo que se ve cuando el dios se deshace de un cinturón (sim/beltPowers.ts):
// con Al agujero, sus puntos se estiran y salen del sistema hacia el agujero negro; con Atraer,
// caen en espiral en el planeta, que destella al recibirlos. Corre en segundos reales (también en
// pausa) y lee del evento lo que hace falta, porque el cinturón ya no está en el mundo.
import type { Rules } from '../rules/config';
import type { SimEvent } from '../sim/events';
import type { PixelCtx } from './painter';
import { radiusForDistance, type SystemFrame } from './systemGeometry';

export const BELT_FX_SECONDS = 1.6;
const DOTS = 60;

interface Gone {
  kind: 'swallowed' | 'gathered';
  hostId: number;
  distance: number;
  metal: boolean;
  at: number;
  /** Hacia dónde está el agujero (radianes, en el mapa) o el planeta que lo recibe. */
  angle: number;
  planetId: number;
}

/** Dónde va el punto `i` de `n` del cinturón que se va, en el momento `k` (0–1). Puro. */
export function goneDot(
  i: number,
  n: number,
  k: number,
  cx: number,
  cy: number,
  r: number,
  kind: Gone['kind'],
  angle: number,
  to: [number, number] | null,
): [number, number] {
  const a = (i / n) * Math.PI * 2;
  const x0 = cx + Math.cos(a) * r;
  const y0 = cy + Math.sin(a) * r;
  if (kind === 'gathered' && to) {
    // Gira mientras cae: cuanto más avanza, más cerca del planeta.
    const e = k * k * (3 - 2 * k);
    const spin = a + e * 1.5;
    const sx = cx + Math.cos(spin) * r * (1 - e);
    const sy = cy + Math.sin(spin) * r * (1 - e);
    return [sx + (to[0] - cx) * e, sy + (to[1] - cy) * e];
  }
  // Al agujero: todo el anillo se estira hacia fuera, hacia donde está el agujero.
  const pull = k * k * r * 4;
  return [x0 + Math.cos(angle) * pull, y0 + Math.sin(angle) * pull];
}

export class BeltFx {
  private gone: Gone[] = [];

  onEvent(e: SimEvent, clock: number): void {
    if (e.type !== 'belt_swallowed' && e.type !== 'belt_gathered') return;
    const swallowed = e.type === 'belt_swallowed';
    this.gone.push({
      kind: swallowed ? 'swallowed' : 'gathered',
      hostId: Number(e.hostId),
      distance: Number(e.distance ?? 1),
      metal: e.metal === true,
      at: clock,
      angle: swallowed
        ? Math.atan2(Number(e.holeY) - Number(e.y ?? 0), Number(e.holeX) - Number(e.x ?? 0))
        : 0,
      planetId: swallowed ? -1 : Number(e.id),
    });
  }

  /** ¿Hay algo que enseñar en el sistema de `hostId`? */
  active(hostId: number, clock: number): boolean {
    this.gone = this.gone.filter((g) => clock - g.at < BELT_FX_SECONDS);
    return this.gone.some((g) => g.hostId === hostId);
  }

  draw(
    ctx: PixelCtx,
    hostId: number,
    f: SystemFrame,
    rules: Rules,
    clock: number,
    planetAt: (id: number) => [number, number] | null,
  ): void {
    for (const g of this.gone) {
      if (g.hostId !== hostId) continue;
      const k = (clock - g.at) / BELT_FX_SECONDS;
      if (k < 0 || k >= 1) continue;
      const r = radiusForDistance(g.distance, f, rules);
      const to = g.kind === 'gathered' ? planetAt(g.planetId) : null;
      ctx.globalAlpha = g.kind === 'swallowed' ? 1 - k : 1 - k * 0.5;
      for (let i = 0; i < DOTS; i++) {
        const [x, y] = goneDot(i, DOTS, k, f.cx, f.cy, r, g.kind, g.angle, to);
        ctx.fillStyle = i % 3 ? (g.metal ? '#a8acb8' : '#8a7458') : '#c8b090';
        ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
      }
      // El planeta destella al recibir lo último.
      if (to && k > 0.8) {
        ctx.globalAlpha = (1 - k) / 0.2;
        ctx.fillStyle = '#ffd65a';
        ctx.fillRect(Math.round(to[0]) - 2, Math.round(to[1]) - 2, 5, 5);
      }
    }
    ctx.globalAlpha = 1;
  }
}
