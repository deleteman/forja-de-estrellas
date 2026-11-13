// Movimiento de las misiones al reordenarse: la que sigue se desliza hasta su fila nueva, la que
// entra aparece con un fundido y la que se va se desvanece donde estaba. Va en segundos reales
// (también en pausa), con el reloj que se le pase. Puro: no dibuja, dice dónde y con qué opacidad.

/** Segundos que tarda una misión en llegar a su fila nueva. */
export const MOVE_SECONDS = 0.35;
/** Segundos del fundido al entrar y al salir. */
export const FADE_SECONDS = 0.3;

/** Lo que se dibuja de una misión: fila (con decimales mientras se mueve) y opacidad. */
export interface MotionItem {
  id: string;
  row: number;
  alpha: number;
  /** Se está yendo: se dibuja pero ya no se puede tocar. */
  leaving: boolean;
}

interface Track {
  from: number;
  to: number;
  /** Cuándo empezó a moverse hacia `to`. */
  movedAt: number;
  /** Cuándo entró (fundido de entrada) o, si se va, cuándo empezó a irse. */
  shownAt: number;
  leftAt: number | null;
}

/** Suave al salir y al llegar. */
export function easeInOut(t: number): number {
  const k = Math.min(1, Math.max(0, t));
  return k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
}

export class MissionMotion {
  private tracks = new Map<string, Track>();

  /** Coloca las misiones en su sitio sin animar (al desplegar el panel). */
  snap(ids: readonly string[], now: number): void {
    this.tracks = new Map(
      ids.map((id, i) => [
        id,
        { from: i, to: i, movedAt: now, shownAt: now - FADE_SECONDS, leftAt: null },
      ]),
    );
  }

  /** Pone al día con la lista de ahora y devuelve qué dibujar. */
  update(ids: readonly string[], now: number): MotionItem[] {
    ids.forEach((id, i) => {
      const t = this.tracks.get(id);
      if (!t || t.leftAt !== null) {
        // Entra (o vuelve cuando se estaba yendo): aparece ya en su fila.
        this.tracks.set(id, { from: i, to: i, movedAt: now, shownAt: now, leftAt: null });
      } else if (t.to !== i) {
        t.from = this.rowOf(t, now);
        t.to = i;
        t.movedAt = now;
      }
    });
    for (const [id, t] of this.tracks) {
      if (!ids.includes(id) && t.leftAt === null) {
        t.from = this.rowOf(t, now);
        t.to = t.from;
        t.leftAt = now;
      }
    }
    const out: MotionItem[] = [];
    for (const [id, t] of this.tracks) {
      const leaving = t.leftAt !== null;
      const alpha = leaving
        ? 1 - (now - t.leftAt!) / FADE_SECONDS
        : Math.min(1, (now - t.shownAt) / FADE_SECONDS);
      if (leaving && alpha <= 0) {
        this.tracks.delete(id);
        continue;
      }
      out.push({ id, row: this.rowOf(t, now), alpha: Math.max(0, alpha), leaving });
    }
    return out;
  }

  private rowOf(t: Track, now: number): number {
    return t.from + (t.to - t.from) * easeInOut((now - t.movedAt) / MOVE_SECONDS);
  }
}
