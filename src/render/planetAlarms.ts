// En la vista de sistema, un planeta al que le acaba de pasar algo malo (la vida se extingue, su
// civilización desaparece o retrocede, lo conquistan, un choque) late con un anillo rojo unos
// segundos, para que no pase desapercibido. Mira la historia de cada planeta; no toca nada.
import type { Planet, PlanetHistory } from '../sim/planets';
import { newEntries } from './surfaceFx';
import { isCatastrophe } from './ui/planetHistory';
import type { PixelCtx } from './painter';

/** Segundos que late el anillo y que duran las explosiones de una guerra nuclear. */
export const ALARM_SECONDS = 4;
export const NUKE_SECONDS = 3;
/** Segundos que tarda la chispa del cinturón en llegar al planeta y en apagarse el golpe. */
export const BELT_SPARK_SECONDS = 1.2;
/** Bombardeo: cada cuánto salta un destello en el planeta. */
const BOMB_EVERY = 0.25;

export class PlanetAlarms {
  private seen = new Map<number, PlanetHistory | undefined>();
  private alarms = new Map<number, number>();
  private nukes = new Map<number, number>();
  private beltSparks = new Map<number, number>();
  private deflections = new Map<number, number>();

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
      if (fresh.some((h) => h.kind === 'meteor' && h.from === 'belt')) {
        this.beltSparks.set(p.id, clock);
      }
      if (fresh.some((h) => h.kind === 'defended' && h.value === 'belt_impact')) {
        this.deflections.set(p.id, clock);
      }
    }
  }

  /** ¿Va una chispa del cinturón hacia este planeta? (0–1, o null). */
  beltSpark(planetId: number, clock: number): number | null {
    const at = this.beltSparks.get(planetId);
    if (at === undefined) return null;
    const t = (clock - at) / BELT_SPARK_SECONDS;
    if (t >= 1 || t < 0) {
      this.beltSparks.delete(planetId);
      return null;
    }
    return t;
  }

  /** ¿Se está desviando un asteroide del cinturón que iba a este planeta? (0–1, o null). */
  deflection(planetId: number, clock: number): number | null {
    const at = this.deflections.get(planetId);
    if (at === undefined) return null;
    const t = (clock - at) / BELT_SPARK_SECONDS;
    if (t >= 1 || t < 0) {
      this.deflections.delete(planetId);
      return null;
    }
    return t;
  }

  /**
   * Un asteroide desviado: viaja del cinturón hacia el planeta, a unos píxeles de él salta un
   * destello azul (el escudo) y sigue de largo torcido hacia fuera, apagándose.
   */
  drawDeflection(
    ctx: PixelCtx,
    fromX: number,
    fromY: number,
    sx: number,
    sy: number,
    r: number,
    t: number,
  ): void {
    const a = Math.atan2(fromY - sy, fromX - sx);
    const hx = sx + Math.cos(a) * (r + 4);
    const hy = sy + Math.sin(a) * (r + 4);
    if (t < 0.45) {
      const k = t / 0.45;
      ctx.fillStyle = '#ffb060';
      ctx.fillRect(
        Math.round(fromX + (hx - fromX) * k),
        Math.round(fromY + (hy - fromY) * k),
        1,
        1,
      );
    } else {
      const k = (t - 0.45) / 0.55;
      // El destello del escudo, un arco por el lado del golpe.
      ctx.globalAlpha = 1 - k;
      ctx.fillStyle = '#8ad8ff';
      for (let i = -3; i <= 3; i++) {
        const b = a + i * 0.25;
        ctx.fillRect(
          Math.round(sx + Math.cos(b) * (r + 3)),
          Math.round(sy + Math.sin(b) * (r + 3)),
          1,
          1,
        );
      }
      // La roca sigue de largo, torcida hacia fuera.
      const out = a + 1.2;
      ctx.globalAlpha = 1 - k * 0.8;
      ctx.fillStyle = '#ffb060';
      ctx.fillRect(
        Math.round(hx + Math.cos(out) * k * 14),
        Math.round(hy + Math.sin(out) * k * 14),
        1,
        1,
      );
    }
    ctx.globalAlpha = 1;
  }

  /**
   * La chispa que sale del cinturón (fromX, fromY) y cae en el planeta: la primera mitad viaja con
   * su estela y la segunda es el golpe, un destello que se apaga y escombros del color de la roca.
   */
  drawBeltSpark(
    ctx: PixelCtx,
    fromX: number,
    fromY: number,
    sx: number,
    sy: number,
    r: number,
    t: number,
  ): void {
    if (t < 0.5) {
      const k = t / 0.5;
      for (let s = 0; s < 5; s++) {
        const back = Math.max(0, k - s * 0.06);
        ctx.globalAlpha = 1 - s * 0.18;
        ctx.fillStyle = s === 0 ? '#fff1d0' : s < 3 ? '#ffb060' : '#8a7458';
        ctx.fillRect(
          Math.round(fromX + (sx - fromX) * back),
          Math.round(fromY + (sy - fromY) * back),
          1,
          1,
        );
      }
    } else {
      const k = (t - 0.5) / 0.5;
      ctx.globalAlpha = 1 - k;
      ctx.fillStyle = k < 0.3 ? '#ffffff' : '#ffd65a';
      const size = Math.round(2 + k * 3);
      // El golpe, en el lado del planeta que da al cinturón.
      const a = Math.atan2(fromY - sy, fromX - sx);
      const hx = sx + Math.cos(a) * r;
      const hy = sy + Math.sin(a) * r;
      ctx.fillRect(Math.round(hx - size / 2), Math.round(hy - size / 2), size, size);
      ctx.fillStyle = '#c8b090';
      for (let i = 0; i < 6; i++) {
        const b = a + (i - 2.5) * 0.45;
        const d = 1 + k * 5;
        ctx.fillRect(Math.round(hx + Math.cos(b) * d), Math.round(hy + Math.sin(b) * d), 1, 1);
      }
    }
    ctx.globalAlpha = 1;
  }

  /** Bombardeo temprano: chispas que saltan sin parar en el borde del planeta, cada vez en otro sitio. */
  drawBombardment(
    ctx: PixelCtx,
    planetId: number,
    sx: number,
    sy: number,
    r: number,
    clock: number,
  ): void {
    const n = Math.floor(clock / BOMB_EVERY);
    for (let i = 0; i < 2; i++) {
      const slot = n - i;
      const k = (clock - slot * BOMB_EVERY) / (BOMB_EVERY * 2);
      if (k < 0 || k >= 1) continue;
      const a = slot * 2.399963 + planetId;
      ctx.globalAlpha = 1 - k;
      ctx.fillStyle = k < 0.4 ? '#fff1d0' : '#ff8a3a';
      const size = k < 0.4 ? 2 : 1;
      ctx.fillRect(
        Math.round(sx + Math.cos(a) * r * 0.8 - size / 2),
        Math.round(sy + Math.sin(a) * r * 0.8 - size / 2),
        size,
        size,
      );
    }
    ctx.globalAlpha = 1;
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
  draw(ctx: PixelCtx, sx: number, sy: number, r: number, t: number, clock: number) {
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
  drawNuke(ctx: PixelCtx, sx: number, sy: number, r: number, t: number): void {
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
  drawFallout(ctx: PixelCtx, sx: number, sy: number, r: number, clock: number) {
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
