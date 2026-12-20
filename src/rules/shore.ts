// Mar abierto (20 dic): en el suelo dibujado la orilla (arena y espuma) entra en el borde de las
// casillas de mar que tocan tierra, así que lo que navega o nada no basta con que esté en una
// casilla de mar: tiene que estar a `margin` casillas de cualquier casilla de tierra. Lo usan el
// barco de los puertos (surface.life.boat) y los animales del agua (surface.fauna.shore).

/** ¿Es mar la casilla k? */
export type IsSea = (k: number) => boolean;

/**
 * ¿Está el punto (x, y) (casillas con decimales) en mar, sin tierra a menos de `margin` casillas?
 * Mira el punto y los ocho de alrededor a esa distancia (el mapa da la vuelta de este a oeste;
 * fuera de arriba y abajo no hay mar).
 */
export function openWater(
  isSea: IsSea,
  cols: number,
  rows: number,
  x: number,
  y: number,
  margin: number,
): boolean {
  for (const dy of [-margin, 0, margin]) {
    const row = Math.floor(y + dy);
    if (row < 0 || row >= rows) return false;
    for (const dx of [-margin, 0, margin]) {
      const col = ((Math.floor(x + dx) % cols) + cols) % cols;
      if (!isSea(row * cols + col)) return false;
    }
  }
  return true;
}

/**
 * El sitio de mar abierto más cercano a la casilla `tile` (el centro de una casilla, a como mucho
 * `reach` casillas), o null si no hay. El barco de un puerto da vueltas alrededor de él.
 */
export function openWaterNear(
  isSea: IsSea,
  cols: number,
  rows: number,
  tile: number,
  margin: number,
  reach: number,
): [number, number] | null {
  const ci = tile % cols;
  const cj = Math.floor(tile / cols);
  let best: [number, number] | null = null;
  let bestD = Infinity;
  for (let dj = -reach; dj <= reach; dj++) {
    for (let di = -reach; di <= reach; di++) {
      const d = di * di + dj * dj;
      if (d >= bestD) continue;
      const x = ci + di + 0.5;
      const y = cj + dj + 0.5;
      if (openWater(isSea, cols, rows, x, y, margin)) {
        best = [x, y];
        bestD = d;
      }
    }
  }
  return best;
}

/** rules.json `surface.life.boat`. */
export interface BoatRules {
  /** Casillas de radio de su vuelta (de este a oeste). */
  radius: number;
  /** Lo que mide la vuelta de norte a sur respecto a la de este a oeste. */
  flatten: number;
  /** Radianes por segundo. */
  turn: number;
  /** Casillas que deja hasta la tierra (su dibujo mide una casilla). */
  shore: number;
  /** Hasta cuántas casillas del puerto busca mar abierto. */
  reach: number;
  /** Ángulos en que se mide la vuelta y cuántos de cada lado suaviza (sin saltos). */
  samples: number;
  smooth: number;
  /**
   * La estela: ondas que nacen cada `period` s donde está el barco (como mucho `rings` a la vez),
   * con radio `start` que crece `grow` casillas/s, achatadas `flatten`, con alfa y grosor `size`
   * (casillas). `shore`: lo que dejan hasta la tierra. `hull`: dónde está el casco bajo el centro
   * del dibujo del barco (casillas): de ahí salen las ondas.
   */
  wake: {
    period: number;
    rings: number;
    start: number;
    grow: number;
    flatten: number;
    alpha: number;
    size: number;
    shore: number;
    hull: number;
  };
}

/** Lo que el barco puede alejarse de `home` en cada uno de `samples` ángulos, ya suavizado. */
export type BoatLoop = number[];

function along(home: [number, number], angle: number, r: number, boat: BoatRules): [number, number] {
  return [home[0] + Math.cos(angle) * r, home[1] + Math.sin(angle) * r * boat.flatten];
}

/**
 * La vuelta del barco: en cada ángulo, hasta dónde llega sin tocar la orilla en todo el camino
 * desde `home` (como mucho `radius`). Luego se suaviza: el mínimo de los vecinos (2·smooth a cada
 * lado) y la media (smooth a cada lado). Cada valor sigue sin pasar del de su ángulo, así que la
 * vuelta nunca toca la orilla y no da saltos.
 */
export function boatLoop(
  isSea: IsSea,
  cols: number,
  rows: number,
  home: [number, number],
  boat: BoatRules,
): BoatLoop {
  const n = boat.samples;
  const steps = 16;
  const raw: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    let r = 0;
    for (let s = 1; s <= steps; s++) {
      const t = (s / steps) * boat.radius;
      const [x, y] = along(home, a, t, boat);
      if (!openWater(isSea, cols, rows, x, y, boat.shore)) break;
      r = t;
    }
    raw.push(r);
  }
  const w = boat.smooth;
  const at = (list: number[], i: number) => list[((i % n) + n) % n]!;
  const low = raw.map((_, i) => {
    let m = Infinity;
    for (let d = -2 * w; d <= 2 * w; d++) m = Math.min(m, at(raw, i + d));
    return m;
  });
  return low.map((_, i) => {
    let sum = 0;
    for (let d = -w; d <= w; d++) sum += at(low, i + d);
    return sum / (2 * w + 1);
  });
}

/** Dónde está el barco en el ángulo `angle` de su vuelta (casillas), entre las muestras. */
export function loopPoint(
  home: [number, number],
  loop: BoatLoop,
  angle: number,
  boat: BoatRules,
): [number, number] {
  const n = loop.length;
  const turn = Math.PI * 2;
  const f = ((((angle % turn) + turn) % turn) / turn) * n;
  const i = Math.floor(f);
  const r = loop[i % n]! + (loop[(i + 1) % n]! - loop[i % n]!) * (f - i);
  return along(home, angle, r, boat);
}

/** Una onda de la estela: hace `ago` segundos que nació donde estaba el barco. */
export interface Ripple {
  ago: number;
  /** Radio de este a oeste (casillas); de norte a sur, × wake.flatten. */
  radius: number;
  alpha: number;
}

/**
 * Las ondas que deja el barco: nace una cada `period` segundos donde está y crece `grow` casillas
 * por segundo mientras se apaga; vive `rings` × `period` segundos. Siempre las mismas para el
 * mismo momento (salen del reloj, no se guardan).
 */
export function wakeRipples(time: number, boat: BoatRules): Ripple[] {
  const { period, rings, grow, alpha } = boat.wake;
  const life = period * rings;
  const newest = Math.floor(time / period) * period;
  const out: Ripple[] = [];
  for (let i = 0; i < rings; i++) {
    const ago = time - (newest - i * period);
    if (ago < 0 || ago >= life) continue;
    const k = ago / life;
    out.push({ ago, radius: boat.wake.start + ago * grow, alpha: alpha * (1 - k) * (1 - k) });
  }
  return out;
}
