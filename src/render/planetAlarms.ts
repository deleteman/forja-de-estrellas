// En la vista de sistema, un planeta al que le acaba de pasar algo malo (la vida se extingue, su
// civilización desaparece o retrocede, lo conquistan, un choque) late con un anillo rojo unos
// segundos, para que no pase desapercibido. Mira la historia de cada planeta; no toca nada.
import type { Planet, PlanetHistory } from '../sim/planets';
import { newEntries } from './surfaceFx';
import { isCatastrophe } from './ui/planetHistory';

/** Segundos que late el anillo y que duran las explosiones de una guerra nuclear. */
export const ALARM_SECONDS = 4;
export const NUKE_SECONDS = 3;

export class PlanetAlarms {
  private seen = new Map<number, PlanetHistory | undefined>();
  private alarms = new Map<number, number>();
  private nukes = new Map<number, number>();

  /** Mira si hay entradas nuevas y malas en la historia de estos planetas. */
  observe(planets: readonly Planet[], clock: number): void {
    for (const p of planets) {
      const last = p.history.at(-1);
      if (!this.seen.has(p.id)) {
        // La primera vez que se ve, lo de antes ya pasó.
        this.seen.set(p.id, last);
        continue;
      }
      if (this.seen.get(p.id) === last) continue;
      const fresh = newEntries(p.history, this.seen.get(p.id));
      this.seen.set(p.id, last);
      if (fresh.some(isCatastrophe)) this.alarms.set(p.id, clock);
      if (fresh.some((h) => h.kind === 'nuclear')) this.nukes.set(p.id, clock);
    }
  }

  /** ¿Late este planeta ahora? (0–1 del tiempo que le queda, o null). */
  alarm(planetId: number, clock: number): number | null {
    const at = this.alarms.get(planetId);
    if (at === undefined) return null;
    const t = (clock - at) / ALARM_SECONDS;
    if (t >= 1 || t < 0) {
      this.alarms.delete(planetId);
      return null;
    }
    return t;
  }

  /** Anillo rojo que se abre y se cierra alrededor del planeta. */
  draw(ctx: CanvasRenderingContext2D, sx: number, sy: number, r: number, t: number, clock: number) {
    const pulse = (Math.sin(clock * 10) + 1) / 2;
    const radius = r + 3 + pulse * 3;
    ctx.globalAlpha = 1 - t;
    ctx.fillStyle = pulse > 0.5 ? '#ff5a3a' : '#ffb0a0';
    const n = 16;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      ctx.fillRect(
        Math.round(sx + Math.cos(a) * radius),
        Math.round(sy + Math.sin(a) * radius),
        1,
        1,
      );
    }
    ctx.globalAlpha = 1;
  }

  /** ¿Hay explosiones nucleares en este planeta ahora? (0–1, o null). */
  nuke(planetId: number, clock: number): number | null {
    const at = this.nukes.get(planetId);
    if (at === undefined) return null;
    const t = (clock - at) / NUKE_SECONDS;
    if (t >= 1 || t < 0) {
      this.nukes.delete(planetId);
      return null;
    }
    return t;
  }

  /** Destellos blancos y bolas de fuego que salpican el planeta, una tras otra, y una onda. */
  drawNuke(ctx: CanvasRenderingContext2D, sx: number, sy: number, r: number, t: number): void {
    const n = 7;
    for (let i = 0; i < n; i++) {
      const local = t * 1.4 - i * 0.1;
      if (local < 0 || local > 0.45) continue;
      const k = local / 0.45;
      const a = i * 2.4;
      const x = sx + Math.cos(a) * (r + 1);
      const y = sy + Math.sin(a) * (r + 1);
      ctx.globalAlpha = 1 - k * 0.8;
      ctx.fillStyle = k < 0.2 ? '#ffffff' : k < 0.55 ? '#ffd65a' : '#ff6a2a';
      const size = Math.round(2 + k * 4);
      ctx.fillRect(Math.round(x - size / 2), Math.round(y - size / 2), size, size);
    }
    // Una onda blanca que se abre al principio.
    if (t < 0.4) {
      const k = t / 0.4;
      ctx.globalAlpha = 1 - k;
      ctx.fillStyle = '#ffffff';
      const radius = r + 2 + k * 10;
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2;
        ctx.fillRect(
          Math.round(sx + Math.cos(a) * radius),
          Math.round(sy + Math.sin(a) * radius),
          1,
          1,
        );
      }
    }
    ctx.globalAlpha = 1;
  }

  /** Mientras dura la radiación: un halo verde que late. */
  drawFallout(ctx: CanvasRenderingContext2D, sx: number, sy: number, r: number, clock: number) {
    const pulse = (Math.sin(clock * 3) + 1) / 2;
    ctx.globalAlpha = 0.35 + 0.35 * pulse;
    ctx.fillStyle = '#9aff5a';
    const n = 14;
    const radius = r + 2;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + clock * 0.4;
      ctx.fillRect(
        Math.round(sx + Math.cos(a) * radius),
        Math.round(sy + Math.sin(a) * radius),
        1,
        1,
      );
    }
    ctx.globalAlpha = 1;
  }
}
