// Rangos del mapa que se ven en el modo grilla: cada uno es una entrada de la tabla RANGES (leer
// sus números de rules.json y decir desde qué cuerpos se mide). Añadir un rango es añadir una
// entrada. Las funciones de aquí son puras: calculan qué celdas caen dentro, no dibujan.
import type { Rules } from '../rules/config';
import { reachScale } from '../rules/physics';
import { LIVING_PHASES, type Body } from '../sim/bodies';
import { galaxyFullReach } from '../sim/galaxy';

/** `fill`: celdas pintadas. `outline`: solo el borde de la zona (para ver si coincide con otra). */
export type RangeStyle = 'fill' | 'outline';

export interface RangeDef {
  id: string;
  label: string;
  color: string;
  style: RangeStyle;
  /** Encendido al abrir la grilla. */
  on: boolean;
  /**
   * Celdas [desde, hasta]: dentro si desde < d ≤ hasta (desde 0 incluye el centro). Con `body`,
   * las de ese cuerpo (la gravedad crece con su masa); sin él, las de una estrella de 1 sol.
   */
  cells(rules: Rules, body?: Body): [number, number];
  /** Crece con la masa del cuerpo (la leyenda lo dice). */
  byMass?: boolean;
  /** Desde qué cuerpos se mide. */
  from(b: Body): boolean;
  /** Se usa con un poder (Órbita): que la gravedad junte antes a las sueltas no lo estorba. */
  byHand?: boolean;
}

const living = (b: Body) => LIVING_PHASES.includes(b.phase);
const any = () => true;

/**
 * Hasta dónde atrae entera la gravedad de un cuerpo y dónde se acaba. El supermasivo atrae aparte
 * (sim/galaxy.ts `centralPull`): entera hasta el 90 % de `supermassive.reachCells` y se apaga en
 * el último décimo; los demás, con su masa (`reachScale`).
 */
export function gravityCells(rules: Rules, b?: Body): [number, number] {
  if (b?.supermassive) return [galaxyFullReach(rules), rules.supermassive.reachCells];
  const s = reachScale(b?.mass ?? 1, rules);
  return [rules.physics.gravityRange * s, (rules.physics.gravityRange + rules.physics.gravityFade) * s];
}

export const RANGES: readonly RangeDef[] = [
  {
    id: 'gravity',
    label: 'gravedad plena',
    color: '#ff4a4a',
    style: 'fill',
    on: true,
    cells: (r, b) => [0, gravityCells(r, b)[0]],
    from: any,
    byMass: true,
  },
  {
    id: 'gravity_fade',
    label: 'gravedad se apaga',
    color: '#ff9a3a',
    style: 'fill',
    on: true,
    cells: (r, b) => gravityCells(r, b),
    from: any,
    byMass: true,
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
  {
    // Con Órbita, a esta distancia o menos queda en pareja cerrada: se pasan gas.
    id: 'close_pair',
    label: 'pareja cerrada (gas)',
    color: '#ffb07a',
    style: 'outline',
    on: false,
    cells: (r) => [0, r.multiples.tightCells],
    from: any,
    byHand: true,
  },
];

/** Distancia (celdas) desde la que dos estrellas sueltas ya no se atraen y se quedan quietas. */
export function stableDistance(rules: Rules): number {
  return rules.physics.gravityRange + rules.physics.gravityFade;
}

/**
 * ¿El rango cae dentro de la gravedad? Entonces no alcanza a ninguna estrella suelta que se
 * quede quieta: antes de llegar, las dos ya están cayendo una sobre otra. Solo para los que
 * empiezan en la estrella (los de gravedad y los que se usan con un poder no cuentan).
 */
export function insideGravity(def: RangeDef, rules: Rules): boolean {
  const [lo, hi] = def.cells(rules);
  if (def.byHand || def.id.startsWith('gravity')) return false;
  return lo === 0 && hi <= stableDistance(rules);
}

/** Etiqueta de la leyenda con sus celdas: «panspermia: 6» o «gravedad se apaga: 6 a 10». */
export function rangeLabel(def: RangeDef, rules: Rules): string {
  const [lo, hi] = def.cells(rules);
  const n = (v: number) => String(v).replace('.', ',');
  const text = lo > 0 ? `${def.label}: ${n(lo)} a ${n(hi)}` : `${def.label}: ${n(hi)}`;
  return def.byMass ? `${text} (más con masa)` : text;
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
  /** Celda de la esquina del recuadro (el que se ve; 0, 0 = el mapa entero con bordes). */
  ox = 0,
  oy = 0,
): Uint8Array {
  const mask = new Uint8Array(cols * rows);
  // Un rango con borde interior (la gravedad que se apaga) es el anillo que no cubre el de
  // dentro de ninguna otra estrella: se pinta hasta `hi` y luego se quita hasta `lo`. Cada cuerpo
  // con sus celdas (la gravedad de un agujero negro llega más lejos).
  const paint = (side: 0 | 1, value: 0 | 1) => {
    for (const b of bodies) {
      if (!def.from(b)) continue;
      const radius = def.cells(rules, b)[side];
      if (side === 0 && radius <= 0) continue;
      const x0 = Math.max(ox, Math.floor(b.x - radius));
      const x1 = Math.min(ox + cols - 1, Math.ceil(b.x + radius));
      const y0 = Math.max(oy, Math.floor(b.y - radius));
      const y1 = Math.min(oy + rows - 1, Math.ceil(b.y + radius));
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          if (Math.hypot(x + 0.5 - b.x, y + 0.5 - b.y) <= radius) {
            mask[(y - oy) * cols + (x - ox)] = value;
          }
        }
      }
    }
  };
  paint(1, 1);
  paint(0, 0);
  return mask;
}
