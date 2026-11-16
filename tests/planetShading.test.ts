// Luz y sombra de los planetas en la vista de sistema: la cara de atrás más oscura y los eclipses
// cuando un planeta interior se alinea con la estrella, con un cono que depende de su tamaño.
import { describe, expect, it } from 'vitest';
import {
  TONE_ALPHA,
  dayTone,
  eclipseTone,
  occludersFor,
  shadePlanet,
  type Light,
  type Occluder,
} from '../src/render/planetShading';

const SUN: Light = { x: 0, y: 0, radius: 6, shines: true };

/** Un PixelCtx que apunta cada rectángulo con su transparencia. */
function recorder() {
  const rects: Array<{ x: number; y: number; w: number; alpha: number }> = [];
  const ctx = {
    fillStyle: '#000000' as string,
    globalAlpha: 1,
    fillRect(x: number, y: number, w: number) {
      rects.push({ x, y, w, alpha: ctx.globalAlpha });
    },
  };
  return { ctx, rects };
}

/** Tono que queda en el píxel (x, y): la transparencia del último rectángulo que lo cubre. */
function alphaAt(rects: ReturnType<typeof recorder>['rects'], x: number, y: number): number {
  let a = 0;
  for (const r of rects) if (r.y === y && x >= r.x && x < r.x + r.w) a = r.alpha;
  return a;
}

describe('día y noche', () => {
  it('la cara que mira a la estrella va iluminada, la de atrás en sombra, y en medio el terminador', () => {
    // Planeta a la derecha de la estrella: mira a la izquierda.
    expect(dayTone(-4, 0, 4, 100, 0, SUN)).toBe(0);
    expect(dayTone(4, 0, 4, 100, 0, SUN)).toBe(2);
    expect(dayTone(0, 3, 4, 100, 0, SUN)).toBe(1);
    // Debajo de la estrella: mira hacia arriba.
    expect(dayTone(0, -4, 4, 0, 100, SUN)).toBe(0);
    expect(dayTone(0, 4, 4, 0, 100, SUN)).toBe(2);
  });

  it('sin luz (un agujero negro), todo el planeta en penumbra', () => {
    const dark = { ...SUN, shines: false };
    expect(dayTone(-4, 0, 4, 100, 0, dark)).toBe(1);
    expect(dayTone(4, 0, 4, 100, 0, dark)).toBe(1);
  });

  it('pinta la mitad de atrás más oscura que el terminador, y no toca la de delante', () => {
    const { ctx, rects } = recorder();
    shadePlanet(ctx, 100, 50, 4, { ...SUN, y: 50 }, [], '#04050c');
    expect(alphaAt(rects, 96, 50)).toBe(0);
    expect(alphaAt(rects, 100, 50)).toBeCloseTo(TONE_ALPHA[1]!);
    expect(alphaAt(rects, 104, 50)).toBeCloseTo(TONE_ALPHA[2]!);
    // Por tramos: como mucho dos rectángulos por fila (terminador y sombra).
    expect(rects.length).toBeLessThanOrEqual(2 * 9);
    expect(ctx.globalAlpha).toBe(1);
  });
});

describe('eclipses', () => {
  const inner: Occluder = { x: 40, y: 0, r: 4 };

  it('justo detrás de un planeta interior, en su umbra: sombra', () => {
    expect(eclipseTone(50, 0, SUN, [inner])).toBe(2);
  });

  it('fuera del cono, o entre la estrella y el que tapa, no hay eclipse', () => {
    expect(eclipseTone(50, 20, SUN, [inner])).toBe(0);
    expect(eclipseTone(20, 0, SUN, [inner])).toBe(0);
  });

  it('la umbra se acaba: muy lejos detrás solo queda penumbra', () => {
    // Umbra: 4 − d × (6 − 4) / 40 llega a 0 a 80 celdas detrás.
    expect(eclipseTone(40 + 70, 0, SUN, [inner])).toBe(2);
    expect(eclipseTone(40 + 100, 0, SUN, [inner])).toBe(1);
  });

  it('un planeta más grande hace sombra más larga y más ancha', () => {
    const small: Occluder = { x: 40, y: 0, r: 2 };
    const big: Occluder = { x: 40, y: 0, r: 5 };
    expect(eclipseTone(100, 0, SUN, [small])).not.toBe(2);
    expect(eclipseTone(100, 0, SUN, [big])).toBe(2);
    expect(eclipseTone(46, 2, SUN, [small])).toBe(1);
    expect(eclipseTone(46, 2, SUN, [big])).toBe(2);
  });

  it('solo tapan los que están más cerca de la estrella', () => {
    const a: Occluder = { x: 30, y: 0, r: 3 };
    const b: Occluder = { x: 60, y: 0, r: 3 };
    expect(occludersFor(b, [a, b], SUN)).toEqual([a]);
    expect(occludersFor(a, [a, b], SUN)).toEqual([]);
  });

  it('un planeta eclipsado se ve oscuro también en su cara de día', () => {
    const { ctx, rects } = recorder();
    // El de fuera, a 60, mira a la estrella por la izquierda (x = 57), que cae en la umbra.
    shadePlanet(ctx, 60, 0, 3, SUN, [{ x: 40, y: 0, r: 4 }], '#04050c');
    expect(alphaAt(rects, 57, 0)).toBeCloseTo(TONE_ALPHA[2]!);
    const { ctx: c2, rects: r2 } = recorder();
    shadePlanet(c2, 60, 0, 3, SUN, [], '#04050c');
    expect(alphaAt(r2, 57, 0)).toBe(0);
  });
});
