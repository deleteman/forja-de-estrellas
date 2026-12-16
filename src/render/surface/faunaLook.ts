// El dibujo de cada especie (data/fauna.json `pixels`): sus píxeles agrupados en tramos de un
// color por fila, con el contorno oscuro alrededor puesto solo (toda casilla vacía que toca a una
// llena por un lado). Puro y guardado por especie: se calcula una vez.
import type { SpeciesDef } from '../../rules/fauna';

/** Un tramo horizontal de un color: fila y, desde la columna x, w píxeles. */
export interface Run {
  x: number;
  y: number;
  w: number;
  color: string;
}

export interface FaunaShape {
  /** Ancho y alto con el contorno (un píxel más por cada lado). */
  w: number;
  h: number;
  runs: Run[];
}

const shapes = new Map<string, FaunaShape>();

/** Los tramos del dibujo de una especie (mirando a la derecha), con su contorno. */
export function faunaShape(
  s: Pick<SpeciesDef, 'id' | 'pixels' | 'colors' | 'outline'>,
): FaunaShape {
  const cached = shapes.get(s.id);
  if (cached) return cached;
  const rows = s.pixels;
  const w0 = Math.max(0, ...rows.map((r) => r.length));
  const w = w0 + 2;
  const h = rows.length + 2;
  // Color de cada píxel con el contorno (fila y columna desplazadas en uno).
  const grid: Array<string | null> = new Array(w * h).fill(null);
  const filled = (i: number, j: number) => {
    const ch = rows[j]?.[i];
    return ch !== undefined && ch !== '.' && ch !== ' ';
  };
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const si = i - 1;
      const sj = j - 1;
      if (filled(si, sj)) grid[j * w + i] = s.colors[rows[sj]![si]!] ?? s.outline;
      else if (filled(si - 1, sj) || filled(si + 1, sj) || filled(si, sj - 1) || filled(si, sj + 1))
        grid[j * w + i] = s.outline;
    }
  }
  const runs: Run[] = [];
  for (let j = 0; j < h; j++) {
    let i = 0;
    while (i < w) {
      const c = grid[j * w + i];
      if (!c) {
        i++;
        continue;
      }
      let e = i + 1;
      while (e < w && grid[j * w + e] === c) e++;
      runs.push({ x: i, y: j, w: e - i, color: c });
      i = e;
    }
  }
  const shape = { w, h, runs };
  shapes.set(s.id, shape);
  return shape;
}
