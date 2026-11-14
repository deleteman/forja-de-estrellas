// Rejilla espacial para las parejas de cuerpos (fase 8): en vez de mirar todos contra todos, cada
// cuerpo solo mira las casillas a su alcance. Devuelve para cada i los j > i en orden creciente,
// así que recorrer i y luego sus j da las mismas parejas en el mismo orden que el doble bucle de
// siempre (sin las que no se alcanzan): la gravedad da lo mismo bit a bit y el primer choque que
// se encuentra es el mismo.

export interface Point {
  x: number;
  y: number;
}

/** Con menos cuerpos que esto, el doble bucle de siempre es más barato que montar la rejilla. */
const GRID_FROM = 24;

const SPAN = 2 ** 21;
const OFFSET = 2 ** 20;

/**
 * Para cada i, los j > i (en orden) con distancia ≤ max(reach[i], reach[j]). Puede incluir alguno
 * más (con pocos cuerpos van todos): quien lo usa hace su comprobación exacta.
 */
export function nearPairs(items: readonly Point[], reach: ArrayLike<number>): number[][] {
  const n = items.length;
  const partners: number[][] = Array.from({ length: n }, () => []);
  if (n < GRID_FROM) {
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) partners[i]!.push(j);
    return partners;
  }
  // Casilla del tamaño del alcance medio: los de alcance grande miran más casillas.
  let sum = 0;
  for (let i = 0; i < n; i++) sum += reach[i]!;
  const cell = Math.max(1, sum / n);
  const buckets = new Map<number, number[]>();
  const gx = new Int32Array(n);
  const gy = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    gx[i] = Math.floor(items[i]!.x / cell);
    gy[i] = Math.floor(items[i]!.y / cell);
    const key = (gy[i]! + OFFSET) * SPAN + (gx[i]! + OFFSET);
    const b = buckets.get(key);
    if (b) b.push(i);
    else buckets.set(key, [i]);
  }
  for (let i = 0; i < n; i++) {
    const r = reach[i]!;
    const r2 = r * r;
    const k = Math.ceil(r / cell);
    const { x, y } = items[i]!;
    for (let yy = gy[i]! - k; yy <= gy[i]! + k; yy++) {
      for (let xx = gx[i]! - k; xx <= gx[i]! + k; xx++) {
        const b = buckets.get((yy + OFFSET) * SPAN + (xx + OFFSET));
        if (!b) continue;
        for (const j of b) {
          if (j === i) continue;
          const dx = items[j]!.x - x;
          const dy = items[j]!.y - y;
          if (dx * dx + dy * dy > r2) continue;
          if (i < j) partners[i]!.push(j);
          else partners[j]!.push(i);
        }
      }
    }
  }
  // Cada pareja puede salir dos veces (la encuentran los dos): orden y sin repetir.
  for (const list of partners) {
    if (list.length < 2) continue;
    list.sort((a, b) => a - b);
    let w = 1;
    for (let r = 1; r < list.length; r++) if (list[r] !== list[w - 1]) list[w++] = list[r]!;
    list.length = w;
  }
  return partners;
}
