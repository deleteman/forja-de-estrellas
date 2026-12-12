// Zoom continuo de la superficie (fase 11, hito 1): umbrales de las capas con su fundido, límites
// del tamaño de la casilla, ancla bajo el dedo y qué horneados dibuja Pixi a cada tamaño.
import { describe, expect, it } from 'vitest';
import { rules, type SurfaceLayer, type SurfaceLod } from '../src/rules/config';
import {
  bakePlan,
  cellRange,
  clampCell,
  lodAlpha,
  lodOn,
  startCell,
  zoomCamAt,
} from '../src/render/surfaceLod';
import { surfaceLayout, tilePoint } from '../src/render/surfaceLayout';

const lod = rules.surface.lod;
const { cols, rows } = rules.surface;
const LAYERS = Object.keys(lod.layers) as SurfaceLayer[];

describe('capas de la superficie por tamaño de casilla', () => {
  it('las capas van de lo grueso a lo fino: bordes, tiles, pueblos y gente', () => {
    const order = ['edges', 'tiles', 'towns', 'people'] as const;
    for (let i = 1; i < order.length; i++) {
      expect(lod.layers[order[i]!]).toBeGreaterThan(lod.layers[order[i - 1]!]);
    }
    expect(lod.layers.people).toBeLessThanOrEqual(lod.maxCell);
  });

  it('cada capa se ve entera desde su umbral y no se ve por debajo de umbral / fade', () => {
    for (const layer of LAYERS) {
      const full = lod.layers[layer];
      expect(lodAlpha(layer, full, lod)).toBe(1);
      expect(lodAlpha(layer, full * 3, lod)).toBe(1);
      expect(lodAlpha(layer, full / lod.fade, lod)).toBe(0);
      expect(lodOn(layer, full / lod.fade - 0.01, lod)).toBe(false);
    }
  });

  it('entre medias se funde sin saltos y siempre a más al acercarse', () => {
    for (const layer of LAYERS) {
      const full = lod.layers[layer];
      let last = 0;
      for (let c = full / lod.fade; c <= full; c += 0.05) {
        const a = lodAlpha(layer, c, lod);
        expect(a).toBeGreaterThanOrEqual(last);
        expect(a - last).toBeLessThan(0.1);
        last = a;
      }
    }
  });

  it('lo más lejano es el mapa de colores: ninguna capa se ve', () => {
    for (const layer of LAYERS) expect(lodOn(layer, lod.minCell, lod)).toBe(false);
  });
});

describe('límites y ancla del zoom', () => {
  it('la casilla no sale de minCell y maxCell; una luna estrecha sube el mínimo', () => {
    expect(clampCell(0.1, cols, cols, lod)).toBe(lod.minCell);
    expect(clampCell(1e4, cols, cols, lod)).toBe(lod.maxCell);
    const moon = cellRange(cols / 2, cols, lod);
    expect(moon.min).toBe(2 * lod.minCell);
    expect(startCell(cols / 2, cols, lod)).toBe(2 * lod.startCell);
  });

  it('el punto del mapa bajo el dedo sigue bajo el dedo al acercar y al alejar', () => {
    let cam = { cell: lod.startCell, scroll: 37.5, panY: 0 };
    cam.panY = surfaceLayout(cam.cell, cols, rows, 0).top;
    for (const [sx, sy, cell] of [
      [100, 128, 9.7],
      [300, 40, 40],
      [12, 200, 5],
    ] as const) {
      const before = tilePoint(sx, sy, surfaceLayout(cam.cell, cols, rows, cam.panY), cam.scroll, cols, rows)!;
      cam = zoomCamAt(cam, sx, sy, cell, cols, rows);
      const after = tilePoint(sx, sy, surfaceLayout(cam.cell, cols, rows, cam.panY), cam.scroll, cols, rows)!;
      expect(after[0]).toBeCloseTo(before[0], 6);
      expect(after[1]).toBeCloseTo(before[1], 6);
    }
  });

  it('al alejarse del todo, el mapa vuelve a caber de alto (el ancla cede, no se ve fuera)', () => {
    let cam = { cell: 32, scroll: 0, panY: -1000 };
    cam = zoomCamAt(cam, 0, 0, lod.minCell, cols, rows);
    const layout = surfaceLayout(cam.cell, cols, rows, cam.panY);
    expect(cam.panY).toBe(layout.top);
    expect(layout.top).toBeGreaterThanOrEqual(0);
  });
});

describe('horneado del suelo en Pixi', () => {
  it('se hornea al tamaño fijo más pequeño que llega a la casilla, y más allá se escala', () => {
    expect(bakePlan(lod.bakeCells[0]!, lod)).toEqual([{ px: lod.bakeCells[0], alpha: 1 }]);
    expect(bakePlan(lod.layers.tiles, lod).at(-1)).toEqual({ px: lod.layers.tiles, alpha: 1 });
    expect(bakePlan(lod.maxCell, lod)).toEqual([{ px: lod.bakeCells.at(-1), alpha: 1 }]);
  });

  it('mientras los tiles se funden, el horneado sin tiles va debajo y el de tiles encima', () => {
    const full = lod.layers.tiles;
    const mid = (full / lod.fade + full) / 2;
    const plan = bakePlan(mid, lod);
    expect(plan).toHaveLength(2);
    expect(plan[0]!.px).toBeLessThan(full);
    expect(plan[0]!.alpha).toBe(1);
    expect(plan[1]!.px).toBe(full);
    expect(plan[1]!.alpha).toBeCloseTo(lodAlpha('tiles', mid, lod));
  });

  it('con los números de otro diseño el plan sigue sus capas', () => {
    const other: SurfaceLod = { ...lod, fade: 2, bakeCells: [3, 12], layers: { ...lod.layers, edges: 6, tiles: 12 } };
    expect(bakePlan(7, other).map((s) => s.px)).toEqual([3, 12]);
    expect(bakePlan(12, other)).toEqual([{ px: 12, alpha: 1 }]);
  });
});
