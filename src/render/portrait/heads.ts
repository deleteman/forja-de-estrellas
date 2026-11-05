// Formas de cabeza del retrato. Cada una dice su alto, su medio ancho máximo, cómo cambia el
// ancho de arriba (t = 0) abajo (t = 1) y a qué altura van los ojos. Añadir una forma es una
// entrada en HEADS (y su id en data/races.json).

export interface HeadShape {
  h: number;
  w: number;
  /** Fracción del medio ancho en la fila t (0 arriba, 1 abajo). */
  width(t: number): number;
  /** Fila de los ojos como fracción del alto. */
  eyes: number;
}

const ellipse = (t: number) => Math.sqrt(Math.max(0, 1 - (2 * t - 1) ** 2));

export const HEADS: Record<string, HeadShape> = {
  round: { h: 15, w: 7, width: ellipse, eyes: 0.45 },
  oval: { h: 17, w: 6, width: ellipse, eyes: 0.45 },
  square: {
    h: 15,
    w: 7,
    width: (t) => Math.pow(Math.max(0, 1 - Math.abs(2 * t - 1) ** 4), 0.25),
    eyes: 0.45,
  },
  /** Reptiliano: la mandíbula sobresale. */
  snout: {
    h: 15,
    w: 7,
    width: (t) => Math.min(1, ellipse(t) * (t > 0.55 ? 1.2 : 1) + (t > 0.85 ? 0.15 : 0)),
    eyes: 0.4,
  },
  /** Alto blanco: estrecha y muy alta. */
  tall: { h: 21, w: 5, width: ellipse, eyes: 0.5 },
  /** Gris: cráneo enorme y barbilla pequeña. */
  bulb: {
    h: 19,
    w: 9,
    width: (t) =>
      t < 0.5 ? Math.sqrt(Math.max(0, 1 - ((0.5 - t) / 0.5) ** 2)) : 1 - (t - 0.5) * 1.5,
    eyes: 0.55,
  },
  /** Mantis: ancha arriba y en punta abajo. */
  triangle: {
    h: 17,
    w: 9,
    width: (t) =>
      t < 0.3 ? Math.sqrt(Math.max(0, 1 - ((0.3 - t) / 0.3) ** 2)) : 1 - ((t - 0.3) / 0.7) * 0.85,
    eyes: 0.35,
  },
};

export function headShape(id: string): HeadShape {
  return HEADS[id] ?? HEADS.round!;
}
