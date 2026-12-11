// Fogonazos de estrella en la vista de sistema: una protuberancia que sale de la superficie, un
// resplandor y una onda naranja que llega hasta donde alcanza (`radiusAU` del evento `flare`),
// con un aviso pequeño junto a la estrella. Lo que le pase a la vida lo cuenta la historia del
// planeta (y su anillo rojo); esto solo enseña el fogonazo. Solo dibuja.
import type { SimEvent } from '../sim/events';
import { measureText } from './font';
import type { Painter, PixelCtx } from './painter';

/** Segundos que dura el fogonazo en pantalla. */
export const FLARE_SECONDS = 2.5;

interface Flare {
  starId: number;
  at: number;
  reachAU: number;
}

export class FlareFx {
  private flares: Flare[] = [];

  /** Apunta un fogonazo (`flare`: `id` es la estrella). */
  onEvent(e: SimEvent, clock: number): void {
    if (e.type !== 'flare') return;
    this.flares = this.flares.filter((f) => clock - f.at < FLARE_SECONDS);
    this.flares.push({ starId: Number(e.id), at: clock, reachAU: Number(e.radiusAU) || 0 });
  }

  /** El fogonazo de esta estrella que se está viendo (null si no hay). */
  current(starId: number, clock: number): { t: number; reachAU: number; at: number } | null {
    for (let i = this.flares.length - 1; i >= 0; i--) {
      const f = this.flares[i]!;
      const t = (clock - f.at) / FLARE_SECONDS;
      if (f.starId === starId && t >= 0 && t < 1) return { t, reachAU: f.reachAU, at: f.at };
    }
    return null;
  }

  /**
   * Dibuja el fogonazo de la estrella en (cx, cy), de radio `starPx`; la onda llega a `reachPx`.
   * Devuelve true si había alguno. `scale` agranda la protuberancia para una estrella grande (la de
   * la pantalla de título): más alta y con más puntos.
   */
  draw(
    ctx: PixelCtx,
    starId: number,
    cx: number,
    cy: number,
    starPx: number,
    reachPx: number,
    clock: number,
    scale = 1,
  ): boolean {
    const flare = this.current(starId, clock);
    if (!flare) return false;
    const { t } = flare;
    const dot = (x: number, y: number, color: string) => {
      ctx.fillStyle = color;
      ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
    };
    // Resplandor: la estrella brilla de más al principio.
    if (t < 0.3) {
      ctx.globalAlpha = 1 - t / 0.3;
      const ring = Math.round(20 * scale);
      for (let i = 0; i < ring; i++) {
        const a = (i / ring) * Math.PI * 2;
        dot(cx + Math.cos(a) * (starPx + 1), cy + Math.sin(a) * (starPx + 1), '#fff6c0');
      }
    }
    // La protuberancia: un arco que sube de la superficie y vuelve a caer.
    const base = flare.at * 2.3;
    const rise = Math.sin(Math.min(1, t / 0.6) * Math.PI);
    ctx.globalAlpha = Math.max(0, 1 - t);
    const loops = Math.round(9 * scale);
    for (let i = 0; i <= loops; i++) {
      const u = i / loops;
      const a = base + (u - 0.5) * 0.9;
      const h = starPx + 1 + Math.sin(u * Math.PI) * (2 + 6 * rise) * scale;
      dot(cx + Math.cos(a) * h, cy + Math.sin(a) * h, i % 2 ? '#ffd65a' : '#ff8a3a');
    }
    // La onda que se abre hasta donde llega el fogonazo, con una franja más tenue detrás.
    const reach = Math.max(reachPx, starPx + 4);
    const front = starPx + (reach - starPx) * Math.min(1, t / 0.7);
    for (const [r, alpha] of [
      [front, 0.95],
      [Math.max(starPx, front - 3), 0.5],
    ] as const) {
      ctx.globalAlpha = Math.max(0, alpha * (1 - t));
      const n = Math.max(32, Math.round(r * 3));
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + clock * 0.5;
        dot(cx + Math.cos(a) * r, cy + Math.sin(a) * r, i % 3 ? '#ff8a3a' : '#ffd65a');
      }
    }
    ctx.globalAlpha = 1;
    return true;
  }

  /** Aviso pequeño bajo la estrella: «¡Fogonazo!» (sin destello ni sacudida). */
  drawWarning(p: Painter, starId: number, x: number, y: number, clock: number): void {
    const flare = this.current(starId, clock);
    if (!flare) return;
    const text = '¡Fogonazo!';
    const w = measureText(text) + 6;
    const bx = Math.round(x - w / 2);
    const alpha = flare.t > 0.8 ? (1 - flare.t) / 0.2 : 1;
    p.rect(bx, y, w, 9, 'rgba(40, 14, 4, 0.85)', alpha);
    p.text(text, bx + 3, y + 2, '#ffb060', 'left', alpha);
  }
}
