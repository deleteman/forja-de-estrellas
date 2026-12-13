// Campos de flujo de los pueblos (fase 11, hito 4): se llega por los caminos, que son lo más
// barato; el agua, los edificios y los objetos están cerrados; costes de rules.surface.people.costs.
import { describe, expect, it } from 'vitest';
import { rules } from '../src/rules/config';
import { downhill, flowField, kindCost, walkGrid } from '../src/rules/flowField';
import { KIND, type GroundGrid } from '../src/rules/settlementGround';

const costs = rules.surface.people.costs;

/** Rejilla desde un dibujo: . hierba, # camino, B edificio, ~ fuera (agua), o objeto en hierba. */
function grid(rows: string[]): GroundGrid {
  const h = rows.length;
  const w = rows[0]!.length;
  const kind = new Uint8Array(w * h);
  const map: Record<string, number> = {
    '.': KIND.nature,
    '#': KIND.path,
    B: KIND.building,
    '~': KIND.out,
    o: KIND.nature,
  };
  rows.forEach((r, y) => [...r].forEach((c, x) => (kind[y * w + x] = map[c]!)));
  return { x: 0, y: 0, w, h, kind };
}

/** Sigue el campo cuesta abajo desde `start` y devuelve las subceldas pisadas. */
function follow(rows: string[], start: number, goal: number): number[] {
  const walk = walkGrid(grid(rows), [], costs);
  const field = flowField(walk, [goal]);
  const path = [start];
  let at = start;
  for (let n = 0; n < 200 && at !== goal; n++) {
    const next = downhill(walk, field, at)[0];
    if (next === undefined) break;
    path.push((at = next));
  }
  return path;
}

describe('campo de flujo', () => {
  it('lo barato es el camino y lo cerrado, el agua y los edificios', () => {
    expect(kindCost(KIND.path, costs)).toBeLessThan(kindCost(KIND.nature, costs));
    expect(kindCost(KIND.building, costs)).toBe(Infinity);
    expect(kindCost(KIND.out, costs)).toBe(Infinity);
  });

  it('llega por el camino aunque el atajo por la hierba sea más corto', () => {
    const rows = [
      '#########',
      '#.......#',
      '#.......#',
      '#.......#',
      '#.......#',
    ];
    const w = rows[0]!.length;
    const start = 4 * w + 0;
    const goal = 4 * w + 8;
    const path = follow(rows, start, goal);
    expect(path[path.length - 1]).toBe(goal);
    const g = grid(rows);
    const onPath = path.filter((i) => g.kind[i] === KIND.path).length;
    expect(onPath).toBe(path.length);
  });

  it('rodea el agua, los edificios y los objetos y no llega a lo que está aislado', () => {
    const rows = ['..~..', '..~..', '..B..', '.....'];
    const path = follow(rows, 0, 4);
    expect(path[path.length - 1]).toBe(4);
    const g = grid(rows);
    for (const i of path) expect([KIND.out, KIND.building]).not.toContain(g.kind[i]);
    // Una isla: sin camino, el coste es Infinity.
    const island = ['..~..', '..~..', '..~..'];
    const field = flowField(walkGrid(grid(island), [], costs), [0]);
    expect(field[4]).toBe(Infinity);
    // Un objeto (árbol, pozo) cierra su subcelda.
    const walk = walkGrid(grid(['...']), [{ x: 1, y: 0, w: 1, h: 1, prop: {} as never }], costs);
    expect(flowField(walk, [0])[2]).toBe(Infinity);
  });

  it('no se cuela en diagonal por una esquina cerrada', () => {
    const rows = ['.B', 'B.'];
    const field = flowField(walkGrid(grid(rows), [], costs), [0]);
    expect(field[3]).toBe(Infinity);
  });
});
