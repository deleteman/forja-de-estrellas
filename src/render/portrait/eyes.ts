// Ojos del retrato: cada forma pinta un ojo con su centro en (x, y). `side` es −1 a la izquierda
// de la cara, 1 a la derecha y 0 en el centro. Añadir una forma es una entrada en EYES.
import { shade, type HeadBox, type PixelGrid } from './grid';

export interface EyeShape {
  /** Cuánto se separan del centro, como fracción del medio ancho de la cara. */
  spread: number;
  paint(g: PixelGrid, x: number, y: number, color: string, side: number): void;
}

const WHITE = '#f4f4f0';

export const EYES: Record<string, EyeShape> = {
  /** Ojo humano: blanco con la pupila hacia dentro. */
  dot: {
    spread: 0.5,
    paint(g, x, y, color, side) {
      g.set(x - 1, y, side > 0 ? color : WHITE);
      g.set(x, y, side > 0 ? WHITE : color);
    },
  },
  /** Grande, negro y rasgado, con un brillo. */
  almond: {
    spread: 0.5,
    paint(g, x, y, color, side) {
      // Rasgado hacia arriba por fuera: tres filas que se estrechan hacia dentro.
      const out = side >= 0 ? 1 : -1;
      g.set(x + out, y - 2, color);
      g.set(x + out * 2, y - 2, color);
      for (let i = -1; i <= 2; i++) g.set(x + out * i, y - 1, color);
      for (let i = -1; i <= 1; i++) g.set(x + out * i, y, color);
      g.set(x - out, y + 1, color);
      g.set(x, y + 1, color);
      g.set(x + out, y - 1, shade(color, -0.35));
    },
  },
  /** Reptiliano: color vivo con una raya de pupila. */
  slit: {
    spread: 0.5,
    paint(g, x, y, color) {
      g.rect(x - 1, y, 2, 2, color);
      g.set(x, y, '#101008');
      g.set(x, y + 1, '#101008');
    },
  },
  /** Insecto: ojos compuestos enormes a los lados, con un brillo. */
  compound: {
    spread: 0.75,
    paint(g, x, y, color) {
      g.rect(x - 1, y - 1, 3, 3, color);
      g.set(x - 2, y, color);
      g.set(x + 2, y, color);
      g.set(x, y - 1, shade(color, -0.6));
    },
  },
};

/**
 * Coloca `count` ojos en la cara: dos en una fila; el tercero en la frente; con cuatro, otra
 * pareja más pequeña debajo.
 */
export function placeEyes(
  g: PixelGrid,
  head: HeadBox,
  count: number,
  shapeId: string,
  color: string,
): void {
  const shape = EYES[shapeId] ?? EYES.dot!;
  const y = head.eyeY;
  const dx = Math.max(2, Math.round(head.halfAt(y) * shape.spread));
  if (count === 1) {
    shape.paint(g, head.cx, y, color, 0);
    return;
  }
  shape.paint(g, head.cx - dx, y, color, -1);
  shape.paint(g, head.cx + dx, y, color, 1);
  if (count === 3) shape.paint(g, head.cx, y - 4, color, 0);
  if (count >= 4) {
    const y2 = y + 4;
    const dx2 = Math.max(2, Math.round(head.halfAt(y2) * shape.spread * 0.7));
    shape.paint(g, head.cx - dx2, y2, color, -1);
    shape.paint(g, head.cx + dx2, y2, color, 1);
  }
}
