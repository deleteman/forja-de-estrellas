// Pelo y detalles del retrato. Cada peinado y cada detalle (orejas, nariz, boca, escamas,
// cresta, antenas, mandíbulas) es una entrada de su tabla; data/races.json dice cuáles tiene cada
// raza. Añadir uno es una entrada aquí y su id en los datos.
import { shade, type HeadBox, type PixelGrid } from './grid';

export type Painter = (g: PixelGrid, head: HeadBox, color: string) => void;

/** Peinados: se pintan sobre la cabeza con el color del pelo. */
export const HAIR: Record<string, Painter> = {
  short(g, head, color) {
    const until = head.top + Math.round((head.bottom - head.top) * 0.28);
    for (let y = head.top - 1; y <= until; y++) {
      const hw = Math.max(head.halfAt(y), head.halfAt(head.top + 1)) + (y > head.top ? 1 : 0);
      for (let x = -hw; x <= hw; x++) g.set(head.cx + x, y, color);
    }
  },
  long(g, head, color) {
    HAIR.short!(g, head, color);
    const from = head.top + 2;
    for (let y = from; y <= head.bottom + 4; y++) {
      const hw = Math.max(head.halfAt(Math.min(y, head.eyeY)), 3);
      for (const side of [-1, 1]) {
        g.set(head.cx + side * (hw + 1), y, color);
        if (y > head.eyeY) g.set(head.cx + side * hw, y, color);
      }
    }
  },
  /** Cresta de pelo en el centro. */
  crest(g, head, color) {
    const until = head.top + Math.round((head.bottom - head.top) * 0.3);
    for (let y = head.top - 3; y <= until; y++) g.rect(head.cx - 1, y, 3, 1, color);
  },
};

/** Detalles fijos de cada raza; `color` es el de los ojos (para las puntas de las antenas). */
export const FEATURES: Record<string, Painter> = {
  ears(g, head) {
    const y = head.eyeY;
    const hw = head.halfAt(y);
    for (const side of [-1, 1]) {
      g.set(head.cx + side * (hw + 1), y, head.skin);
      g.set(head.cx + side * (hw + 1), y + 1, shade(head.skin, 0.15));
    }
  },
  nose(g, head) {
    g.set(head.cx, head.eyeY + 2, shade(head.skin, 0.2));
    g.set(head.cx, head.eyeY + 3, shade(head.skin, 0.3));
  },
  mouth(g, head) {
    const y = head.eyeY + Math.max(4, Math.round((head.bottom - head.eyeY) * 0.6));
    g.rect(head.cx - 1, y, 3, 1, shade(head.skin, 0.45));
  },
  /** Escamas: un punteado más oscuro sobre la piel. */
  scales(g, head) {
    const dark = shade(head.skin, 0.25);
    for (let y = head.top + 1; y < head.bottom; y++) {
      const hw = head.halfAt(y);
      for (let x = -hw + 1; x < hw; x++) {
        if ((x + 2 * y) % 4 !== 0 || Math.abs(y - head.eyeY) <= 1) continue;
        if (g.get(head.cx + x, y) === head.skin) g.set(head.cx + x, y, dark);
      }
    }
  },
  /** Cresta de hueso en lo alto de la cabeza. */
  crest_ridge(g, head) {
    const dark = shade(head.skin, 0.3);
    g.rect(head.cx, head.top - 2, 1, 3, dark);
    g.set(head.cx - 1, head.top - 1, dark);
    g.set(head.cx + 1, head.top - 1, dark);
  },
  antennae(g, head, color) {
    const dark = shade(head.skin, 0.3);
    for (const side of [-1, 1]) {
      const x0 = head.cx + side * 2;
      for (let i = 1; i <= 5; i++) g.set(x0 + side * Math.floor(i / 2), head.top - i, dark);
      g.set(x0 + side * 3, head.top - 6, color);
      g.set(x0 + side * 3, head.top - 7, color);
    }
  },
  mandibles(g, head) {
    const dark = shade(head.skin, 0.35);
    for (const side of [-1, 1]) {
      g.set(head.cx + side * 2, head.bottom, dark);
      g.set(head.cx + side * 2, head.bottom + 1, dark);
      g.set(head.cx + side, head.bottom + 2, dark);
    }
  },
};
