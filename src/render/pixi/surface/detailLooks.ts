// El suelo a 48 px (fase 11, art/terreno/): qué variante de su bioma lleva cada casilla y qué
// parejas de borde entran en ella. A diferencia de los 16 px, una casilla puede llevar varias
// parejas a la vez (arena y agua) y, además de la máscara de lados, las esquinas de dentro (la
// columna 16-19 de bordes.png, cuando «lo otro» solo está en una diagonal). Cada pareja es una
// entrada de PAIR_RULES (qué casillas la llevan y qué vecinas cuentan como «lo otro»); su fila,
// su bioma y su orilla están en data/tileset.json `detail.pairs`. Puro: no importa pixi.js.
import type { DetailDef } from '../assets/Tileset';
import { neighborAt, mask4 } from './Autotile';

/** Bits de las esquinas de dentro en el valor de una pareja (por encima de la máscara de lados). */
export const CORNER_NE = 16;
export const CORNER_SE = 32;
export const CORNER_SW = 64;
export const CORNER_NW = 128;

/** Esquinas en el orden de las columnas 16-19 de bordes.png: bit, diagonal y lados que la tapan. */
export const CORNERS = [
  { bit: CORNER_NE, dx: 1, dy: -1 },
  { bit: CORNER_SE, dx: 1, dy: 1 },
  { bit: CORNER_SW, dx: -1, dy: 1 },
  { bit: CORNER_NW, dx: -1, dy: -1 },
] as const;

/** Lo que una regla de pareja sabe de una casilla. */
export interface PairCell {
  sea: boolean;
  /** Río: tierra que se dibuja como agua (con su pareja propia, sin espuma). */
  river: boolean;
  biome: string;
}

export interface PairRule {
  /** ¿Lleva esta casilla la pareja? */
  applies: (c: PairCell) => boolean;
  /** ¿Cuenta la vecina `c` como «lo otro» para la casilla `self`? */
  isOther: (c: PairCell, self: PairCell) => boolean;
}

/** Las parejas que conoce el juego, por su `id` de tileset.json. */
export const PAIR_RULES: Record<string, PairRule> = {
  // La tierra junto al mar (el hielo de mar no: ese es la pareja del hielo).
  water: { applies: (c) => !c.sea, isOther: (c) => c.sea && c.biome !== 'sea_ice' },
  // Las copas del bosque entran en cualquier tierra vecina que no sea bosque (ni río).
  forest: {
    applies: (c) => !c.sea && !c.river && c.biome !== 'forest',
    isOther: (c) => c.biome === 'forest' && !c.sea && !c.river,
  },
  // La tierra junto a un río (el río mismo no: sus casillas ya son agua).
  river: { applies: (c) => !c.sea && !c.river, isOther: (c) => c.river },
  // La tierra junto al hielo de mar, también la nieve (si no, una costa nevada contra el mar helado
  // quedaba recta).
  ice: {
    applies: (c) => !c.sea && !c.river,
    isOther: (c) => c.biome === 'sea_ice',
  },
  // La nieve entra con su propio dibujo en la tierra de al lado. En el bosque no: ese borde ya lo
  // hacen sus copas entrando en la nieve, y con las dos parejas cada lado entraba en el otro.
  snow: {
    applies: (c) => !c.sea && !c.river && c.biome !== 'snow' && c.biome !== 'forest',
    isOther: (c) => c.biome === 'snow' && !c.sea && !c.river,
  },
  sand: {
    applies: (c) => !c.sea && !c.river && c.biome === 'grass',
    isOther: (c) => c.biome === 'desert' && !c.river,
  },
};

/**
 * Máscara de lados y esquinas de dentro (0..255) de una casilla para una prueba de «lo otro». Una
 * esquina cuenta si su diagonal es «lo otro» y ninguna de las dos vecinas de ese lado lo es.
 */
export function pairValue(
  k: number,
  cols: number,
  rows: number,
  isOther: (j: number) => boolean,
): number {
  let v = mask4(k, cols, rows, isOther);
  const other = (dx: number, dy: number) => {
    const j = neighborAt(k, dx, dy, cols, rows);
    return j !== null && isOther(j);
  };
  for (const c of CORNERS) {
    if (other(c.dx, c.dy) && !other(c.dx, 0) && !other(0, c.dy)) v |= c.bit;
  }
  return v;
}

/** Columnas de bordes.png que lleva un valor de pareja: la de la máscara y las de sus esquinas. */
export function pairColumns(value: number): number[] {
  const out: number[] = [];
  if (value & 15) out.push(value & 15);
  CORNERS.forEach((c, i) => {
    if (value & c.bit) out.push(16 + i);
  });
  return out;
}

export interface DetailInput {
  cols: number;
  rows: number;
  detail: DetailDef;
  cell: (k: number) => PairCell;
  /** Color del suelo de cada casilla: lo que entra por un borde lleva el de la vecina. */
  fill: (k: number) => number;
  /** Variante (0..variants-1) de la casilla. */
  variant: (k: number) => number;
}

export interface DetailLooks {
  /** Variante del dibujo del bioma de cada casilla. */
  variant: Uint8Array;
  /** Por casilla y pareja (k × pares + p): máscara de lados y esquinas, 0 si no la lleva. */
  pairs: Uint8Array;
  /** Color de lo que entra (el de la primera vecina que es «lo otro»), por casilla y pareja. */
  pairTint: Uint32Array;
}

export function detailLooks(input: DetailInput): DetailLooks {
  const { cols, rows, detail } = input;
  const n = cols * rows;
  const P = detail.pairs.length;
  const out: DetailLooks = {
    variant: new Uint8Array(n),
    pairs: new Uint8Array(n * P),
    pairTint: new Uint32Array(n * P),
  };
  const cells: PairCell[] = [];
  for (let k = 0; k < n; k++) cells.push(input.cell(k));
  const rulesOf = detail.pairs.map((p) => PAIR_RULES[p.id]);
  for (let k = 0; k < n; k++) {
    out.variant[k] = input.variant(k) % Math.max(1, detail.variants);
    rulesOf.forEach((rule, p) => {
      if (!rule || !rule.applies(cells[k]!)) return;
      const other = (j: number) => rule.isOther(cells[j]!, cells[k]!);
      const v = pairValue(k, cols, rows, other);
      if (!v) return;
      out.pairs[k * P + p] = v;
      const from = otherNeighbor(k, cols, rows, other);
      out.pairTint[k * P + p] = input.fill(from ?? k);
    });
  }
  return out;
}

/** La primera vecina que es «lo otro»: los lados antes que las diagonales. */
export function otherNeighbor(
  k: number,
  cols: number,
  rows: number,
  isOther: (j: number) => boolean,
): number | null {
  const steps = [
    [0, -1],
    [1, 0],
    [0, 1],
    [-1, 0],
    ...CORNERS.map((c) => [c.dx, c.dy]),
  ];
  for (const [dx, dy] of steps) {
    const j = neighborAt(k, dx!, dy!, cols, rows);
    if (j !== null && isOther(j)) return j;
  }
  return null;
}
