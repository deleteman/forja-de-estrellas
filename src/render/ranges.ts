// Rangos del mapa que se ven en el modo grilla: cada uno es una entrada de la tabla RANGES (leer
// sus números de rules.json y decir desde qué cuerpos se mide). Añadir un rango es añadir una
// entrada. Las funciones de aquí son puras: calculan qué celdas caen dentro, no dibujan.
import type { Rules } from '../rules/config';
import { LIVING_PHASES, type Body } from '../sim/bodies';

/** `fill`: celdas pintadas. `outline`: solo el borde de la zona (para ver si coincide con otra). */
export type RangeStyle = 'fill' | 'outline';

export interface RangeDef {
  id: string;
  label: string;
  color: string;
  style: RangeStyle;
  /** Encendido al abrir la grilla. */
  on: boolean;
  /** Celdas [desde, hasta]: dentro si desde < d ≤ hasta (desde 0 incluye el centro). */
  cells(rules: Rules): [number, number];
  /** Desde qué cuerpos se mide. */
  from(b: Body): boolean;
}

const living = (b: Body) => LIVING_PHASES.includes(b.phase);
const any = () => true;

export const RANGES: readonly RangeDef[] = [
  {
    id: 'gravity',
    label: 'gravedad plena',
    color: '#ff4a4a',
    style: 'fill',
    on: true,
    cells: (r) => [0, r.physics.gravityRange],
    from: any,
  },
  {
    id: 'gravity_fade',
    label: 'gravedad se apaga',
    color: '#ff9a3a',
    style: 'fill',
    on: true,
    cells: (r) => [r.physics.gravityRange, r.physics.gravityRange + r.physics.gravityFade],
    from: any,
  },
  {
    id: 'panspermia',
    label: 'panspermia',
    color: '#5aff7a',
    style: 'outline',
    on: true,
    cells: (r) => [0, r.life.panspermia.reachCells],
    from: living,
  },
  {
    id: 'expansion',
    label: 'expansión interestelar',
    color: '#5ad8ff',
    style: 'outline',
    on: true,
    cells: (r) => [0, r.life.expansion.reachCells],
    from: living,
  },
  {
    id: 'supernova',
    label: 'peligro de supernova',
    color: '#d070ff',
    style: 'outline',
    on: false,
    cells: (r) => [0, r.life.supernovaDangerCells],
    from: living,
  },
  {
    id: 'capture',
    label: 'captura en pareja',
    color: '#ffe04a',
    style: 'outline',
    on: false,
    cells: (r) => [0, r.multiples.captureCells],
    from: any,
  },
];

/** Distancia (celdas) desde la que dos estrellas sueltas ya no se atraen y se quedan quietas. */
export function stableDistance(rules: Rules): number {
  return rules.physics.gravityRange + rules.physics.gravityFade;
}

/**
 * ¿El rango cae dentro de la gravedad? Entonces no alcanza a ninguna estrella suelta que se
 * quede quieta: antes de llegar, las dos ya están cayendo una sobre otra. Solo para los que
 * empiezan en la estrella (los de gravedad no cuentan).
 */
export function insideGravity(def: RangeDef, rules: Rules): boolean {
  const [lo, hi] = def.cells(rules);
  return !def.id.startsWith('gravity') && lo === 0 && hi <= stableDistance(rules);
}

/** Etiqueta de la leyenda con sus celdas: «panspermia: 6» o «gravedad se apaga: 6 a 10». */
export function rangeLabel(def: RangeDef, rules: Rules): string {
  const [lo, hi] = def.cells(rules);
  const n = (v: number) => String(v).replace('.', ',');
  return lo > 0 ? `${def.label}: ${n(lo)} a ${n(hi)}` : `${def.label}: ${n(hi)}`;
}

/**
 * Celdas dentro del rango, medidas desde el centro de cada celda: 1 dentro, 0 fuera. La unión de
 * todos los cuerpos de `bodies` que cuentan para el rango.
 */
export function rangeMask(
  def: RangeDef,
  bodies: readonly Body[],
  rules: Rules,
  cols: number,
  rows: number,
): Uint8Array {
  const mask = new Uint8Array(cols * rows);
  const [lo, hi] = def.cells(rules);
  // Un rango con borde interior (la gravedad que se apaga) es el anillo que no cubre el de
  // dentro de ninguna otra estrella: se pinta hasta `hi` y luego se quita hasta `lo`.
  const paint = (radius: number, value: 0 | 1) => {
    for (const b of bodies) {
      if (!def.from(b)) continue;
      const x0 = Math.max(0, Math.floor(b.x - radius));
      const x1 = Math.min(cols - 1, Math.ceil(b.x + radius));
      const y0 = Math.max(0, Math.floor(b.y - radius));
      const y1 = Math.min(rows - 1, Math.ceil(b.y + radius));
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          if (Math.hypot(x + 0.5 - b.x, y + 0.5 - b.y) <= radius) mask[y * cols + x] = value;
        }
      }
    }
  };
  paint(hi, 1);
  if (lo > 0) paint(lo, 0);
  return mask;
}
