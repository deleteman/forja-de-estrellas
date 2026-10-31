// Posición de cada elemento en la tabla periódica: 18 columnas, 7 filas y las dos filas de
// lantánidos y actínidos debajo (filas 7 y 8).

export interface Cell {
  row: number;
  col: number;
}

export function tablePosition(z: number): Cell {
  if (z === 1) return { row: 0, col: 0 };
  if (z === 2) return { row: 0, col: 17 };
  if (z <= 4) return { row: 1, col: z - 3 };
  if (z <= 10) return { row: 1, col: z - 5 + 12 };
  if (z <= 12) return { row: 2, col: z - 11 };
  if (z <= 18) return { row: 2, col: z - 13 + 12 };
  if (z <= 36) return { row: 3, col: z - 19 };
  if (z <= 54) return { row: 4, col: z - 37 };
  if (z <= 56) return { row: 5, col: z - 55 };
  if (z <= 71) return { row: 7, col: z - 57 + 2 };
  if (z <= 86) return { row: 5, col: z - 72 + 3 };
  if (z <= 88) return { row: 6, col: z - 87 };
  if (z <= 103) return { row: 8, col: z - 89 + 2 };
  return { row: 6, col: z - 104 + 3 };
}
