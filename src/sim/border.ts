// Bordes del mapa (fase 8). Con bordes, a menos de `map.border.cells` celdas del borde un cuerpo
// que se aleja frena y se le empuja hacia dentro (más cuanto más cerca del borde): casi nunca llega
// a tocarlo, y si llega (muy rápido), rebota como siempre (`physics.edgeBounce`). En el infinito no
// hay bordes; solo el tope de coordenadas del gas, que nadie alcanza jugando.
import type { Rules } from '../rules/config';
import type { Body } from './bodies';
import type { GasGrid } from './chunks';

/** Freno y empujón de un eje: devuelve la velocidad nueva. */
function softAxis(pos: number, v: number, lo: number, hi: number, rules: Rules): number {
  const { cells, push, brake } = rules.map.border;
  if (cells <= 0 || hi - lo <= cells * 2) return v;
  const fromLo = pos - lo;
  const fromHi = hi - pos;
  if (fromLo < cells) {
    const t = 1 - Math.max(0, fromLo) / cells;
    if (v < 0) v *= 1 - brake * t;
    return v + push * t;
  }
  if (fromHi < cells) {
    const t = 1 - Math.max(0, fromHi) / cells;
    if (v > 0) v *= 1 - brake * t;
    return v - push * t;
  }
  return v;
}

/** Antes de mover: el borde suave frena y empuja hacia dentro (solo con bordes). */
export function softBorder(b: Body, gas: GasGrid, rules: Rules): void {
  if (gas.infinite) return;
  b.vx = softAxis(b.x, b.vx, 0, gas.cols, rules);
  b.vy = softAxis(b.y, b.vy, 0, gas.rows, rules);
}

/** Después de mover: nadie sale del mapa (rebota en el borde de verdad). */
export function hardBorder(b: Body, gas: GasGrid, rules: Rules): void {
  const bounce = rules.physics.edgeBounce;
  const [x0, y0, x1, y1] = gas.infinite
    ? [gas.minX, gas.minY, gas.maxX, gas.maxY]
    : [0, 0, gas.cols, gas.rows];
  if (b.x < x0) {
    b.x = x0;
    b.vx = Math.abs(b.vx) * bounce;
  } else if (b.x > x1) {
    b.x = x1;
    b.vx = -Math.abs(b.vx) * bounce;
  }
  if (b.y < y0) {
    b.y = y0;
    b.vy = Math.abs(b.vy) * bounce;
  } else if (b.y > y1) {
    b.y = y1;
    b.vy = -Math.abs(b.vy) * bounce;
  }
}

/** El recuadro donde puede estar el centro de algo (para sistemas y órbitas). */
export function mapBox(gas: GasGrid): { x0: number; y0: number; x1: number; y1: number } {
  return gas.infinite
    ? { x0: gas.minX, y0: gas.minY, x1: gas.maxX, y1: gas.maxY }
    : { x0: 0, y0: 0, x1: gas.cols, y1: gas.rows };
}
