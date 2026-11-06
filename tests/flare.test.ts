// Los fogonazos de estrella se ven: en la vista de sistema con su onda y un aviso pequeño, y en
// el mapa general solo el chispazo, sin aviso.
import { describe, expect, it } from 'vitest';
import { rules } from '../src/rules/config';
import { COMPOSITION_LENGTH } from '../src/rules/groups';
import type { Camera } from '../src/render/camera';
import { CanvasPainter } from '../src/render/canvas/CanvasPainter';
import { Effects } from '../src/render/fx/Effects';
import { FLARE_SECONDS, FlareFx } from '../src/render/flareLayer';
import { SystemView } from '../src/render/screens/systemView';
import { UiFrame } from '../src/render/ui/widgets';
import type { SimEvent } from '../src/sim/events';
import { formPlanets } from '../src/sim/planets';
import { addStar, createWorld } from '../src/sim/world';

function fakeCtx(fills: string[] = []): CanvasRenderingContext2D {
  const state: Record<string | symbol, unknown> = { fillStyle: '', globalAlpha: 1 };
  return new Proxy(state, {
    get(t, k) {
      if (k in t) return t[k];
      if (k === 'fillRect') return () => fills.push(String(t.fillStyle));
      if (k === 'createImageData' || k === 'getImageData') {
        return (...a: number[]) => {
          const [w, h] = a.length > 2 ? [a[2]!, a[3]!] : [a[0]!, a[1]!];
          return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) };
        };
      }
      return () => undefined;
    },
    set: (t, k, v) => ((t[k] = v), true),
  }) as unknown as CanvasRenderingContext2D;
}

const flare = (id: number): SimEvent =>
  ({ type: 'flare', year: 0, id, radiusAU: 0.3, x: 40, y: 30 }) as SimEvent;

describe('fogonazos', () => {
  it('el efecto dura FLARE_SECONDS y es solo de su estrella', () => {
    const fx = new FlareFx();
    fx.onEvent(flare(7), 10);
    fx.onEvent({ type: 'supernova', year: 0 } as SimEvent, 10);
    expect(fx.current(7, 10.5)).toMatchObject({ reachAU: 0.3 });
    expect(fx.current(8, 10.5)).toBeNull();
    expect(fx.current(7, 10 + FLARE_SECONDS + 0.01)).toBeNull();
    const fills: string[] = [];
    expect(fx.draw(fakeCtx(fills), 7, 100, 100, 6, 40, 10.5)).toBe(true);
    expect(fills).toContain('#ff8a3a');
    expect(fx.draw(fakeCtx(), 7, 100, 100, 6, 40, 20)).toBe(false);
  });

  it('en la vista de sistema se ven la onda y el aviso «¡Fogonazo!»', () => {
    const world = createWorld(rules, 3);
    const c = new Array<number>(COMPOSITION_LENGTH).fill(0);
    c[0] = 70;
    const star = addStar(world, { mass: 0.3, x: 40, y: 30, composition: c }, rules);
    formPlanets(world, rules, star, 2);
    const view = new SystemView();
    view.enter(star);
    const g = globalThis as { document?: unknown };
    const hadDocument = 'document' in g;
    g.document ??= {
      createElement: () => ({ width: 0, height: 0, getContext: () => fakeCtx() }),
    };
    const paint = (clock: number) => {
      const fills: string[] = [];
      view.draw(fakeCtx(fills), new UiFrame(), world, rules, clock, 0, false, {
        tapPlanet: () => undefined,
        tapStar: () => undefined,
        openStar: () => undefined,
        dropPlanet: () => undefined,
        canDrag: () => false,
        close: () => undefined,
      });
      return fills;
    };
    try {
      expect(paint(1)).not.toContain('rgba(40, 14, 4, 0.85)');
      view.onEvent(flare(star.id), 1);
      const fills = paint(1.5);
      expect(fills).toContain('#ff8a3a');
      expect(fills).toContain('rgba(40, 14, 4, 0.85)');
      expect(paint(1 + FLARE_SECONDS + 0.1)).not.toContain('rgba(40, 14, 4, 0.85)');
    } finally {
      if (!hadDocument) delete g.document;
    }
  });

  it('en el mapa general, solo el chispazo naranja', () => {
    const fx = new Effects(rules);
    fx.onEvent(flare(1));
    fx.update(0.2);
    const fills: string[] = [];
    const camera = {
      toScreen: (x: number, y: number) => [x, y],
      cellPx: 4,
      zoom: 1,
    } as unknown as Camera;
    fx.draw(new CanvasPainter(fakeCtx(fills)), camera);
    expect(fills.some((f) => f === '#ff8a3a' || f === '#ffd65a')).toBe(true);
  });
});
