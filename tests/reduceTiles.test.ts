// Tiles de 16 px reducidos a 8 para la zoom de 8 px por casilla (pixi/assets/reduceTiles.ts): cada
// bloque de 2 × 2 queda encendido si lo están al menos `minOn` de sus cuatro píxeles.
import { describe, expect, it } from 'vitest';
import { REDUCE_MIN_ON, reduceSheet } from '../src/render/pixi/assets/reduceTiles';
import type { AtlasDef } from '../src/render/pixi/assets/Tileset';

/** Una hoja de dos tiles de 4 px con 1 de separación (como la de Kenney, en pequeño). */
const ATLAS: AtlasDef = { file: '', tile: 4, margin: 0, spacing: 1, cols: 2, rows: 1 };
const W = 9;

function sheet(on: Array<[number, number]>): Uint8ClampedArray {
  const rgba = new Uint8ClampedArray(W * 4 * 4);
  for (const [x, y] of on) rgba.fill(255, (y * W + x) * 4, (y * W + x) * 4 + 4);
  return rgba;
}

const lit = (r: ReturnType<typeof reduceSheet>) => {
  const out: string[] = [];
  for (let y = 0; y < r.height; y++) {
    let row = '';
    for (let x = 0; x < r.width; x++) row += r.rgba[(y * r.width + x) * 4 + 3] ? '#' : '.';
    out.push(row);
  }
  return out;
};

describe('reducir los tiles a la mitad', () => {
  it('la hoja nueva tiene las mismas columnas y filas, sin separación', () => {
    const r = reduceSheet(sheet([]), W, ATLAS, 2);
    expect([r.width, r.height, r.tile]).toEqual([4, 2, 2]);
  });

  it('una línea de un píxel se queda con 2 de 4 y se va con 3 de 4', () => {
    // Una línea vertical en la primera columna del primer tile.
    const line = sheet([0, 1, 2, 3].map((y) => [0, y]));
    expect(lit(reduceSheet(line, W, ATLAS, 2))).toEqual(['#...', '#...']);
    expect(lit(reduceSheet(line, W, ATLAS, 3))).toEqual(['....', '....']);
  });

  it('cada tile se lee en su sitio, saltando la separación', () => {
    // Un bloque lleno de 2 × 2 abajo a la derecha del segundo tile (empieza en x = 5).
    const block = sheet([
      [7, 2],
      [8, 2],
      [7, 3],
      [8, 3],
    ]);
    expect(lit(reduceSheet(block, W, ATLAS, 3))).toEqual(['....', '...#']);
  });

  it('objetos más finos que los bordes, para que no se pierda la costa', () => {
    expect(REDUCE_MIN_ON.kenney[2]).toBeGreaterThan(REDUCE_MIN_ON.terrain[2]);
    expect(REDUCE_MIN_ON.kenney[4]).toBeGreaterThan(REDUCE_MIN_ON.terrain[4]);
  });

  it('a un cuarto, cada bloque de 4 × 4 es un píxel', () => {
    // Dos tiles de 4 px: el primero con media columna encendida (8 de 16), el segundo vacío.
    const half = sheet(
      [0, 1, 2, 3].flatMap((y) => [[0, y] as [number, number], [1, y] as [number, number]]),
    );
    const r = reduceSheet(half, W, ATLAS, 8, 4);
    expect([r.width, r.height, r.tile]).toEqual([2, 1, 1]);
    expect(lit(r)).toEqual(['#.']);
    expect(lit(reduceSheet(half, W, ATLAS, 9, 4))).toEqual(['..']);
  });
});
