// Estilos de la superficie de una luna (fase 10, anexo 1 § 2, «Superficie de una luna»): una luna
// helada es una costra de hielo con grietas, una rocosa un campo de cráteres y una volcánica un
// llano de azufre con lagos de lava. Ninguna tiene mar propio: el agua de la helada está debajo.
// Cada estilo es un módulo registrado en MOON_SURFACES (registry.ts); su número, en data/moons.json.
import type { MoonSurfaceRules } from '../moons';

/** Lo que un estilo marca al generar el mapa: casilla → id de bioma (de data/surface.json). */
export type SurfaceMarks = Map<number, string>;

export interface MoonSurfaceStyle {
  id: string;
  /** Las marcas del mapa (grietas, cráteres, lava), siempre iguales con el mismo azar. */
  marks(rnd: () => number, cols: number, rows: number, m: MoonSurfaceRules): SurfaceMarks;
  /** Costra de hielo con un océano posible debajo: Hundir hasta el agua la abre. */
  ice?: boolean;
}

/** Un entero en [min, max] con el azar dado. */
export function between(rnd: () => number, [min, max]: [number, number]): number {
  return min + Math.floor(rnd() * (max - min + 1));
}

/** La casilla (i, j) dando la vuelta a lo ancho; null si cae fuera por arriba o por abajo. */
export function tileAt(i: number, j: number, cols: number, rows: number): number | null {
  const jj = Math.round(j);
  if (jj < 0 || jj >= rows) return null;
  return jj * cols + ((((Math.round(i) % cols) + cols) % cols) as number);
}

/** Las casillas a distancia d (en casillas, redondeada) del centro, para d de 0 a r. */
export function ring(
  ci: number,
  cj: number,
  r: number,
  cols: number,
  rows: number,
  keep: (d: number) => boolean,
): number[] {
  const out: number[] = [];
  for (let dj = -r; dj <= r; dj++) {
    for (let di = -r; di <= r; di++) {
      const d = Math.round(Math.hypot(di, dj));
      if (d > r || !keep(d)) continue;
      const k = tileAt(ci + di, cj + dj, cols, rows);
      if (k !== null) out.push(k);
    }
  }
  return out;
}
