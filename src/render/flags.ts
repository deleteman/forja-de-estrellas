// Banderas de las civilizaciones: 8 dibujos de 8 × 8 con dos colores de la paleta del diseñador
// ('#' = segundo color, '.' = primero). El dibujo y los colores los elige rules/names.ts.
import type { Flag } from '../rules/names';
import { paletteColor } from './civLayer';

export const FLAG_SHAPES: readonly string[][] = [
  // Franjas horizontales
  ['........', '........', '########', '########', '........', '........', '########', '########'],
  // Franja vertical
  ['...##...', '...##...', '...##...', '...##...', '...##...', '...##...', '...##...', '...##...'],
  // Cruz
  ['...##...', '...##...', '...##...', '########', '########', '...##...', '...##...', '...##...'],
  // Diagonal
  ['#.......', '##......', '###.....', '####....', '#####...', '######..', '#######.', '########'],
  // Círculo
  ['........', '..####..', '.######.', '.######.', '.######.', '.######.', '..####..', '........'],
  // Triángulo al asta
  ['#.......', '###.....', '#####...', '#######.', '#######.', '#####...', '###.....', '#.......'],
  // Cuarteles
  ['####....', '####....', '####....', '####....', '....####', '....####', '....####', '....####'],
  // Borde
  ['########', '#......#', '#......#', '#......#', '#......#', '#......#', '#......#', '########'],
];

/** Dibuja la bandera con su esquina superior izquierda en (x, y), a `scale` píxeles por casilla. */
export function drawFlag(
  ctx: CanvasRenderingContext2D,
  flag: Flag,
  x: number,
  y: number,
  scale = 1,
): void {
  const shape = FLAG_SHAPES[flag.pattern % FLAG_SHAPES.length]!;
  const [a, b] = [paletteColor(flag.colors[0]), paletteColor(flag.colors[1])];
  shape.forEach((row, j) => {
    for (let i = 0; i < row.length; i++) {
      ctx.fillStyle = row[i] === '#' ? b : a;
      ctx.fillRect(x + i * scale, y + j * scale, scale, scale);
    }
  });
}
