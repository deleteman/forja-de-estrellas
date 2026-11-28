// Contador de población que se anima: el número cuenta hacia arriba o hacia abajo hasta el nuevo
// valor, y una caída brusca (guerra, plaga, meteorito) sale en rojo unos segundos. Lo usan la
// vista de superficie, la ficha de planeta y la pestaña Vida.
import type { Rules } from '../../rules/config';
import { isSharpDrop, shortCount } from '../../rules/population';
import { THEME } from './widgets';

/** Segundos que se ve en rojo una caída brusca. */
export const DROP_SECONDS = 2.5;
/** Rapidez con la que el número llega al nuevo valor (por segundo, en escala logarítmica). */
const SPEED = 4;
export const DROP_COLOR = '#ff5a5a';

interface Shown {
  value: number;
  target: number;
  at: number;
  redUntil: number;
}

export class PopCounter {
  private shown = new Map<string, Shown>();

  /** El número que se ve ahora para `key` (sube o baja hacia `target`) y su color. */
  read(key: string, target: number, time: number, rules: Rules): { text: string; color: string } {
    let s = this.shown.get(key);
    if (!s) {
      s = { value: target, target, at: time, redUntil: -Infinity };
      this.shown.set(key, s);
    }
    if (target !== s.target) {
      if (isSharpDrop(s.target, target, rules)) s.redUntil = time + DROP_SECONDS;
      s.target = target;
    }
    const dt = Math.max(0, time - s.at);
    s.at = time;
    // En escala logarítmica, para que pasar de mil a un millón no sea un salto.
    const a = Math.log1p(s.value);
    const b = Math.log1p(target);
    const t = Math.min(1, dt * SPEED);
    s.value = Math.abs(b - a) < 1e-3 ? target : Math.expm1(a + (b - a) * t);
    return {
      text: shortCount(s.value),
      color: time < s.redUntil ? DROP_COLOR : THEME.text,
    };
  }
}

/** El de todo el juego (cada pantalla usa su propia clave). */
export const POP_COUNTER = new PopCounter();
