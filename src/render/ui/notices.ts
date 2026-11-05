// Avisos que no pausan el juego: la medalla de logro (entra desde arriba y se queda 3 s) y
// mensajes cortos encima de la barra de poderes.
import { drawText, wrapText } from '../font';
import { VIEW_H, VIEW_W } from '../screen';
import { THEME, drawPanel } from './widgets';

export const MEDAL_SECONDS = 3;
const SLIDE = 0.25;
const TOAST_SECONDS = 2.2;

interface Medal {
  title: string;
  lesson: string;
  t: number;
}

export class Notices {
  private medals: Medal[] = [];
  private toast: {
    text: string;
    t: number;
    seconds: number;
    /** Dibuja una imagen de 32 × 32 a la izquierda del texto (el retrato de una civilización). */
    picture?: (ctx: CanvasRenderingContext2D, x: number, y: number) => void;
  } | null = null;

  medal(title: string, lesson: string): void {
    this.medals.push({ title, lesson, t: 0 });
  }

  say(
    text: string,
    seconds = TOAST_SECONDS,
    picture?: (ctx: CanvasRenderingContext2D, x: number, y: number) => void,
  ): void {
    this.toast = { text, t: 0, seconds, ...(picture ? { picture } : {}) };
  }

  update(dtSec: number): void {
    const m = this.medals[0];
    if (m && !this.holdMedals) {
      m.t += dtSec;
      if (m.t > MEDAL_SECONDS + SLIDE * 2) this.medals.shift();
    }
    if (this.toast) {
      this.toast.t += dtSec;
      if (this.toast.t > this.toast.seconds) this.toast = null;
    }
  }

  /** Mientras hay una pantalla abierta las medallas esperan (no taparían su botón de cerrar). */
  holdMedals = false;

  draw(ctx: CanvasRenderingContext2D): void {
    const m = this.holdMedals ? undefined : this.medals[0];
    if (m) {
      const w = 200;
      const lines = wrapText(m.lesson, w - 12);
      const h = 18 + lines.length * 7;
      const x = VIEW_W - w - 2;
      const total = MEDAL_SECONDS + SLIDE * 2;
      const enter = Math.min(1, m.t / SLIDE);
      const leave = Math.min(1, Math.max(0, (total - m.t) / SLIDE));
      const y = Math.round(-h + (h + 2) * Math.min(enter, leave));
      drawPanel(ctx, { x, y, w, h });
      ctx.fillStyle = THEME.gold;
      ctx.fillRect(x, y, 2, h);
      drawText(ctx, `¡Logro! ${m.title}`, x + 6, y + 4, THEME.gold);
      lines.forEach((line, i) => drawText(ctx, line, x + 6, y + 13 + i * 7, THEME.text));
    }
    if (this.toast?.picture) {
      const lines = wrapText(this.toast.text, 180);
      const h = Math.max(36, 6 + lines.length * 7);
      const w = Math.max(...lines.map((l) => l.length * 4)) + 48;
      const x = Math.round((VIEW_W - w) / 2);
      const y = VIEW_H - 40 - h;
      drawPanel(ctx, { x, y, w, h });
      this.toast.picture(ctx, x + 2, y + Math.round((h - 32) / 2));
      const ty = y + Math.round((h - lines.length * 7) / 2) + 1;
      lines.forEach((line, i) => drawText(ctx, line, x + 40, ty + i * 7, THEME.text));
    } else if (this.toast) {
      const lines = wrapText(this.toast.text, 220);
      const h = 6 + lines.length * 7;
      const w = Math.max(...lines.map((l) => l.length * 4)) + 12;
      const x = Math.round((VIEW_W - w) / 2);
      const y = VIEW_H - 40 - h;
      drawPanel(ctx, { x, y, w, h });
      lines.forEach((line, i) =>
        drawText(ctx, line, VIEW_W / 2, y + 4 + i * 7, THEME.text, 1, 'center'),
      );
    }
  }
}
