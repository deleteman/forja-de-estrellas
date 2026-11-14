// Tamaños de mundo y bordes (fase 8): los bordes suaves frenan y devuelven a los cuerpos; en el
// infinito no hay bordes y lo que se va lejos de todo se pierde en el vacío.
import { describe, expect, it } from 'vitest';
import { rules } from '../src/rules/config';
import { infiniteSizeIndex, mapSizeFor, withLaws } from '../src/rules/laws';
import { activeBodies } from '../src/sim/activeBodies';
import { cellKey, densityAt } from '../src/sim/gas';
import { addGasAt } from '../src/sim/gas';
import { moveBodies } from '../src/sim/gravity';
import { updateVoid } from '../src/sim/void';
import { addStar, createWorld, step, type World } from '../src/sim/world';
import { sizeChoices, sizePick } from '../src/render/screens/mapSizes';

const infiniteRules = withLaws(rules, { ...rules.laws, mapSize: infiniteSizeIndex(rules) });
/** Sin rozamiento, para ver solo el borde. */
const slick = { ...rules, physics: { ...rules.physics, friction: 0 } };

function infiniteWorld(): World {
  return createWorld(infiniteRules, 1);
}

describe('tamaños de mundo', () => {
  it('pequeño 96 × 64, mediano 128 × 96, grande 512 × 512 y el infinito al final', () => {
    expect(rules.map.sizes).toEqual([
      [96, 64],
      [128, 96],
      [512, 512],
    ]);
    expect(mapSizeFor(rules)).toEqual({ cols: 96, rows: 64 });
    expect(mapSizeFor(infiniteRules)).toEqual({ cols: 128, rows: 96, infinite: true });
    const w = infiniteWorld();
    expect(w.gas.infinite).toBe(true);
    expect(w.gas.minX).toBeLessThan(-100000);
  });

  it('el infinito tiene candado hasta tenerlo', () => {
    const locked = sizeChoices(rules, () => false);
    expect(locked.map((c) => c.label)).toEqual(['96×64', '128×96', '512×512', 'Infinito']);
    expect(locked[3]!.locked).toBe('map:infinite');
    expect(sizeChoices(rules, () => true)[3]!.locked).toBeNull();
    expect(sizePick(rules, 3, () => false)).toEqual({ index: 3, text: 'infinito', locked: 'map:infinite' });
    expect(sizePick(rules, 2, () => false).text).toBe('de 512 × 512 celdas');
  });

  it('en el infinito el gas va más allá de la zona del principio, también en negativo', () => {
    const w = infiniteWorld();
    addGasAt(w.gas, cellKey(-500, 3000), 1, [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect(densityAt(w.gas, cellKey(-500, 3000))).toBeCloseTo(1, 6);
  });
});

describe('bordes suaves', () => {
  it('un cuerpo que va hacia el borde frena y vuelve sin tocarlo', () => {
    const w = createWorld(rules, 1);
    const b = addStar(w, { mass: 1, x: w.gas.cols - 12, y: 30, vx: 0.05 }, rules);
    let maxX = b.x;
    for (let i = 0; i < 2000; i++) {
      moveBodies([b], slick, w.gas);
      maxX = Math.max(maxX, b.x);
    }
    expect(maxX).toBeLessThan(w.gas.cols);
    expect(b.vx).toBeLessThan(0);
    expect(b.x).toBeLessThan(w.gas.cols - rules.map.border.cells);
  });

  it('lejos del borde no cambia nada', () => {
    const w = createWorld(rules, 1);
    const b = addStar(w, { mass: 1, x: 48, y: 32, vx: 0.05, vy: -0.02 }, rules);
    moveBodies([b], slick, w.gas);
    expect([b.vx, b.vy]).toEqual([0.05, -0.02]);
  });

  it('muy rápido, rebota en el borde de verdad y no sale del mapa', () => {
    const w = createWorld(rules, 1);
    const b = addStar(w, { mass: 1, x: 2, y: 2, vx: -0.4, vy: -0.4 }, rules);
    for (let i = 0; i < 20; i++) moveBodies([b], slick, w.gas);
    expect(b.x).toBeGreaterThanOrEqual(0);
    expect(b.y).toBeGreaterThanOrEqual(0);
  });

  it('en el infinito no hay borde: sigue de largo', () => {
    const w = infiniteWorld();
    const b = addStar(w, { mass: 1, x: 120, y: 30, vx: 0.05 }, infiniteRules);
    for (let i = 0; i < 400; i++) moveBodies([b], { ...infiniteRules, physics: slick.physics }, w.gas);
    expect(b.x).toBeCloseTo(140, 6);
    expect(b.vx).toBe(0.05);
  });
});

describe('perderse en el vacío (infinito)', () => {
  const every = rules.map.void.checkSteps;
  const far = rules.map.void.lostCells;

  function check(w: World): void {
    for (let i = 0; i < every; i++) updateVoid(w, infiniteRules);
  }

  it('un cuerpo solo, lejos de todo y de la vista, se pierde: diario, quieto y sin moverse', () => {
    const w = infiniteWorld();
    w.watch = { x0: 0, y0: 0, x1: 100, y1: 60 };
    addStar(w, { mass: 1, x: 50, y: 30 }, infiniteRules);
    const lost = addStar(w, { mass: 1, x: 50 + far + 200, y: 30, vx: 0.05 }, infiniteRules);
    check(w);
    expect(lost.adrift).toBe(true);
    expect(lost.vx).toBe(0);
    const e = w.journal.find((x) => x.type === 'body_lost')!;
    expect(e).toMatchObject({ id: lost.id, x: lost.x });
    expect(activeBodies(w, infiniteRules)).not.toContain(lost);
    // Sigue envejeciendo aunque no se mueva.
    const [x, age] = [lost.x, lost.age];
    for (let i = 0; i < 10; i++) step(w, infiniteRules);
    expect(lost.x).toBe(x);
    expect(lost.age).toBeGreaterThan(age);
  });

  it('si se mira o algo se le acerca, vuelve', () => {
    const w = infiniteWorld();
    w.watch = { x0: 0, y0: 0, x1: 100, y1: 60 };
    const lost = addStar(w, { mass: 1, x: 2000, y: 30 }, infiniteRules);
    check(w);
    expect(lost.adrift).toBe(true);
    w.watch = { x0: 1950, y0: 0, x1: 2050, y1: 60 };
    check(w);
    expect(lost.adrift).toBeUndefined();
  });

  it('no se pierde con compañía, con gas cerca o mientras se ve', () => {
    const w = infiniteWorld();
    w.watch = { x0: 0, y0: 0, x1: 100, y1: 60 };
    const a = addStar(w, { mass: 1, x: 3000, y: 30 }, infiniteRules);
    addStar(w, { mass: 1, x: 3000 + far / 2, y: 30 }, infiniteRules);
    const b = addStar(w, { mass: 1, x: -3000, y: 30 }, infiniteRules);
    addGasAt(w.gas, cellKey(-3000 + far / 2, 30), 1, [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    const c = addStar(w, { mass: 1, x: 50, y: 30 }, infiniteRules);
    check(w);
    expect([a.adrift, b.adrift, c.adrift]).toEqual([undefined, undefined, undefined]);
  });

  it('con bordes nunca se pierde nada', () => {
    const w = createWorld(rules, 1);
    const b = addStar(w, { mass: 1, x: 90, y: 60 }, rules);
    for (let i = 0; i < every; i++) updateVoid(w, rules);
    expect(b.adrift).toBeUndefined();
  });
});
