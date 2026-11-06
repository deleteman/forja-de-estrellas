// Autotiling de la superficie: qué tile de borde lleva cada casilla según sus vecinas. Una máscara
// de 4 bits (norte, este, sur, oeste) dice hacia qué lados hay «lo otro» (agua junto a tierra,
// hielo, arena...) y elige uno de los 16 tiles de su pareja en art/terrain/edges.png. El mapa da
// la vuelta en horizontal; arriba del todo y abajo del todo no hay vecina (cuenta como igual).
// Puro: no importa pixi.js.

export const N = 1;
export const E = 2;
export const S = 4;
export const W = 8;
/** Esquinas, solo para la máscara de 8 vecinas (preparada para tiles de 47; aún sin usar). */
export const NE = 16;
export const SE = 32;
export const SW = 64;
export const NW = 128;

/** Casilla vecina en (dx, dy), con la vuelta en horizontal; null fuera por arriba o por abajo. */
export function neighborAt(
  k: number,
  dx: number,
  dy: number,
  cols: number,
  rows: number,
): number | null {
  const i = k % cols;
  const j = Math.floor(k / cols) + dy;
  if (j < 0 || j >= rows) return null;
  return j * cols + ((((i + dx) % cols) + cols) % cols);
}

/** Máscara de 4 bits: hacia qué lados la vecina es «lo otro». 0..15. */
export function mask4(
  k: number,
  cols: number,
  rows: number,
  isOther: (k: number) => boolean,
): number {
  let m = 0;
  const side = (dx: number, dy: number, bit: number) => {
    const n = neighborAt(k, dx, dy, cols, rows);
    if (n !== null && isOther(n)) m |= bit;
  };
  side(0, -1, N);
  side(1, 0, E);
  side(0, 1, S);
  side(-1, 0, W);
  return m;
}

/**
 * Máscara de 8 vecinas: la de 4 más las esquinas, cada esquina solo si sus dos lados ya son «lo
 * otro» (así salen 47 casos distintos, el juego de tiles «blob»).
 */
export function mask8(
  k: number,
  cols: number,
  rows: number,
  isOther: (k: number) => boolean,
): number {
  let m = mask4(k, cols, rows, isOther);
  const corner = (dx: number, dy: number, bit: number, a: number, b: number) => {
    if ((m & a) === 0 || (m & b) === 0) return;
    const n = neighborAt(k, dx, dy, cols, rows);
    if (n !== null && isOther(n)) m |= bit;
  };
  corner(1, -1, NE, N, E);
  corner(1, 1, SE, S, E);
  corner(-1, 1, SW, S, W);
  corner(-1, -1, NW, N, W);
  return m;
}

/** La columna del tile en su fila de edges.png es la máscara misma (0 = sin borde). */
export function edgeColumn(mask: number): number {
  return mask & 15;
}
