// Movimiento de las misiones: la que sigue se desliza a su fila nueva, la que entra aparece con un
// fundido, la que se va se desvanece donde estaba; y las filas a medio camino se dibujan bien.
import { describe, expect, it } from 'vitest';
import {
  FADE_SECONDS,
  MOVE_SECONDS,
  MissionMotion,
  easeInOut,
  type MotionItem,
} from '../src/render/ui/missionsMotion';
import { missionRowRect, missionsLayout } from '../src/render/ui/missionsPanel';

const byId = (items: MotionItem[]) => Object.fromEntries(items.map((i) => [i.id, i]));

describe('movimiento de las misiones', () => {
  it('al desplegar, cada una está ya en su fila y opaca', () => {
    const m = new MissionMotion();
    m.snap(['a', 'b', 'c'], 10);
    expect(m.update(['a', 'b', 'c'], 10)).toEqual([
      { id: 'a', row: 0, alpha: 1, leaving: false },
      { id: 'b', row: 1, alpha: 1, leaving: false },
      { id: 'c', row: 2, alpha: 1, leaving: false },
    ]);
  });

  it('la que sube se desliza: a mitad de camino está entre las dos filas', () => {
    const m = new MissionMotion();
    m.snap(['a', 'b', 'c'], 0);
    m.update(['c', 'a', 'b'], 1);
    const mid = byId(m.update(['c', 'a', 'b'], 1 + MOVE_SECONDS / 2));
    expect(mid.c!.row).toBeCloseTo(1);
    expect(mid.a!.row).toBeCloseTo(0.5);
    const end = byId(m.update(['c', 'a', 'b'], 1 + MOVE_SECONDS));
    expect([end.c!.row, end.a!.row, end.b!.row]).toEqual([0, 1, 2]);
  });

  it('la nueva entra con un fundido y la que se va se desvanece donde estaba', () => {
    const m = new MissionMotion();
    m.snap(['a', 'b', 'c'], 0);
    const start = byId(m.update(['a', 'b', 'd'], 2));
    expect(start.d).toMatchObject({ row: 2, alpha: 0, leaving: false });
    expect(start.c).toMatchObject({ row: 2, alpha: 1, leaving: true });
    const half = byId(m.update(['a', 'b', 'd'], 2 + FADE_SECONDS / 2));
    expect(half.d!.alpha).toBeCloseTo(0.5);
    expect(half.c!.alpha).toBeCloseTo(0.5);
    const done = byId(m.update(['a', 'b', 'd'], 2 + FADE_SECONDS + 0.01));
    expect(done.c).toBeUndefined();
    expect(done.d!.alpha).toBe(1);
  });

  it('si la que se iba vuelve, aparece otra vez en su fila', () => {
    const m = new MissionMotion();
    m.snap(['a', 'b'], 0);
    m.update(['a'], 1);
    const back = byId(m.update(['a', 'b'], 1.1));
    expect(back.b).toMatchObject({ row: 1, leaving: false });
  });

  it('la curva arranca y llega despacio', () => {
    expect(easeInOut(0)).toBe(0);
    expect(easeInOut(0.5)).toBeCloseTo(0.5);
    expect(easeInOut(1)).toBe(1);
    expect(easeInOut(2)).toBe(1);
    expect(easeInOut(0.1)).toBeLessThan(0.1);
  });

  it('una fila a medio camino cae entre sus dos vecinas, dentro del panel', () => {
    const { panel, rows } = missionsLayout(3, 384);
    const r = missionRowRect(1.5, 3, 384);
    expect(r.y).toBeGreaterThan(rows[1]!.y);
    expect(r.y).toBeLessThan(rows[2]!.y);
    expect(missionRowRect(2, 3, 384).y + rows[2]!.h).toBeLessThanOrEqual(panel.y + panel.h);
  });
});
