// Autotiling de la superficie: la máscara de 4 vecinas en sus 16 casos, la vuelta del mapa en
// horizontal, los polos y un lago en una isla (el ejemplo del GDD).
import { describe, expect, it } from 'vitest';
import {
  E,
  N,
  NE,
  NW,
  S,
  W,
  edgeColumn,
  mask4,
  mask8,
  neighborAt,
} from '../src/render/pixi/surface/Autotile';

/** Mapa de texto: '~' agua, '#' tierra. */
function grid(rows: string[]) {
  const cols = rows[0]!.length;
  const cells = rows.join('');
  return {
    cols,
    rows: rows.length,
    water: (k: number) => cells[k] === '~',
    at: (x: number, y: number) => y * cols + x,
  };
}

describe('mask4', () => {
  it('da los 16 casos según qué vecinas son «lo otro»', () => {
    for (let m = 0; m < 16; m++) {
      // Una casilla de tierra en medio de un 3 × 3; agua en los lados que dice la máscara.
      const rows = ['###', '###', '###'].map((r) => r.split(''));
      if (m & N) rows[0]![1] = '~';
      if (m & E) rows[1]![2] = '~';
      if (m & S) rows[2]![1] = '~';
      if (m & W) rows[1]![0] = '~';
      const g = grid(rows.map((r) => r.join('')));
      expect(mask4(g.at(1, 1), g.cols, g.rows, g.water), `máscara ${m}`).toBe(m);
      expect(edgeColumn(m)).toBe(m);
    }
  });

  it('las esquinas no cuentan en la de 4', () => {
    const g = grid(['~#~', '###', '~#~']);
    expect(mask4(g.at(1, 1), g.cols, g.rows, g.water)).toBe(0);
  });

  it('el mapa da la vuelta: la primera columna es vecina de la última', () => {
    const g = grid(['####', '~##~', '####']);
    expect(neighborAt(g.at(0, 1), -1, 0, g.cols, g.rows)).toBe(g.at(3, 1));
    // La tierra de la columna 1 tiene agua al oeste; la de la 2, al este.
    expect(mask4(g.at(1, 1), g.cols, g.rows, g.water)).toBe(W);
    expect(mask4(g.at(2, 1), g.cols, g.rows, g.water)).toBe(E);
    // El agua de la columna 0 ve la de la 3 al oeste (agua: no es «lo otro» para el agua).
    expect(mask4(g.at(0, 1), g.cols, g.rows, (k) => !g.water(k))).toBe(E | N | S);
  });

  it('arriba del todo y abajo del todo no hay vecina', () => {
    const g = grid(['###', '###']);
    expect(neighborAt(g.at(1, 0), 0, -1, g.cols, g.rows)).toBeNull();
    expect(neighborAt(g.at(1, 1), 0, 1, g.cols, g.rows)).toBeNull();
    expect(mask4(g.at(1, 0), g.cols, g.rows, () => true)).toBe(E | S | W);
  });

  it('un lago en una isla: costa por fuera y por dentro', () => {
    const g = grid(['~~~~~~~', '~#####~', '~#~~~#~', '~#~~~#~', '~#####~', '~~~~~~~']);
    const m = (x: number, y: number) => mask4(g.at(x, y), g.cols, g.rows, g.water);
    expect(m(1, 1)).toBe(N | W); // esquina noroeste de la isla: mar arriba y a la izquierda
    expect(m(3, 1)).toBe(N | S); // borde norte: mar arriba, lago abajo
    expect(m(1, 2)).toBe(E | W); // lado oeste: mar a la izquierda, lago a la derecha
    expect(m(5, 4)).toBe(E | S); // esquina sureste
    expect(m(3, 4)).toBe(N | S); // borde sur: lago arriba, mar abajo
  });
});

describe('mask8 (preparada, aún sin usar)', () => {
  it('cuenta una esquina solo si sus dos lados ya son «lo otro»', () => {
    const corner = grid(['~~#', '~##', '###']);
    expect(mask8(corner.at(1, 1), corner.cols, corner.rows, corner.water)).toBe(N | W | NW);
    const lone = grid(['~##', '###', '###']);
    expect(mask8(lone.at(1, 1), lone.cols, lone.rows, lone.water)).toBe(0);
    const all = grid(['~~~', '~#~', '~~~']);
    expect(mask8(all.at(1, 1), all.cols, all.rows, all.water)).toBe(255);
    expect(NE).toBe(16);
  });
});
