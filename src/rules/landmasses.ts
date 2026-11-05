// Continentes e islas de una superficie (para los logros Pangea y Archipiélago). Pura: recibe qué
// casillas son tierra y cuenta las masas de tierra unidas (por los cuatro lados, dando la vuelta
// en horizontal). Las de menos de `minTiles` casillas son escollos y no cuentan como isla.
import { neighbors } from './surfaceLife';

export interface Landmasses {
  /** Masas de tierra de al menos minTiles casillas. */
  islands: number;
  /** Casillas de tierra y su fracción del mapa. */
  landTiles: number;
  landShare: number;
}

export function landmasses(
  land: ArrayLike<number | boolean>,
  cols: number,
  rows: number,
  minTiles: number,
): Landmasses {
  const n = cols * rows;
  const seen = new Uint8Array(n);
  let islands = 0;
  let landTiles = 0;
  const stack: number[] = [];
  for (let start = 0; start < n; start++) {
    if (!land[start] || seen[start]) continue;
    // Relleno de esta masa de tierra.
    let size = 0;
    seen[start] = 1;
    stack.push(start);
    while (stack.length > 0) {
      const k = stack.pop()!;
      size++;
      for (const nb of neighbors(k, cols, rows)) {
        if (land[nb] && !seen[nb]) {
          seen[nb] = 1;
          stack.push(nb);
        }
      }
    }
    landTiles += size;
    if (size >= minTiles) islands++;
  }
  return { islands, landTiles, landShare: n > 0 ? landTiles / n : 0 };
}
