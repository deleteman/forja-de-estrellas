// Pincel Tribu: con él elegido aparece la fila de personalidades (Al azar y las de rules.json);
// la elegida se recuerda y llega a placeLife.
import { describe, expect, it } from 'vitest';
import { rules } from '../src/rules/config';
import { COMPOSITION_LENGTH } from '../src/rules/groups';
import { stageIndex } from '../src/rules/life';
import { SurfaceView } from '../src/render/screens/surfaceView';
import {
  RANDOM_PERSONALITY,
  tribeOptionRects,
  tribeOptions,
} from '../src/render/screens/tribeOptions';
import { VIEW_W } from '../src/render/screen';
import { UiFrame } from '../src/render/ui/widgets';
import type { PlaceOptions } from '../src/sim/placeLife';
import { formPlanets } from '../src/sim/planets';
import { startLife } from '../src/sim/life';
import { planetSurface } from '../src/sim/surface';
import { addStar, createWorld, drainEvents } from '../src/sim/world';

function fakeCtx(): CanvasRenderingContext2D {
  const state: Record<string | symbol, unknown> = { fillStyle: '', imageSmoothingEnabled: true };
  return new Proxy(state, {
    get(t, k) {
      if (k in t) return t[k];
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

function setup() {
  const world = createWorld(rules, 9);
  const c = new Array<number>(COMPOSITION_LENGTH).fill(0);
  c[0] = 70;
  const s = addStar(world, { mass: 1, x: 40, y: 30, composition: c }, rules);
  const p = formPlanets(world, rules, s, 1)[0]!;
  p.cls = 'rocky';
  p.type = 'ocean';
  p.distance = 1;
  p.bars = { iron: 0.2, rock: 0.5, water: 0.12, gases: 0.16, carbon: 0.02 };
  p.elements = [1, 6, 7, 8, 15, 16];
  startLife(world, p, s);
  p.life!.stage = stageIndex('complex', rules);
  drainEvents(world);
  return { world, s, p, map: planetSurface(world, rules, p, s) };
}

describe('opciones del pincel Tribu', () => {
  it('Al azar primero y después cada personalidad, con mayúscula', () => {
    const opts = tribeOptions(rules);
    expect(opts[0]).toEqual({ id: RANDOM_PERSONALITY, label: 'Al azar' });
    expect(opts.slice(1).map((o) => o.id)).toEqual(rules.life.personalities.map((p) => p.id));
    expect(opts[1]!.label).toBe('Pacífica');
  });

  it('los botones caben en pantalla y no se pisan', () => {
    const rects = tribeOptionRects(4, 94);
    for (let i = 0; i < rects.length; i++) {
      expect(rects[i]!.x + rects[i]!.w).toBeLessThanOrEqual(VIEW_W);
      if (i > 0) expect(rects[i]!.x).toBeGreaterThanOrEqual(rects[i - 1]!.x + rects[i - 1]!.w);
    }
  });

  it('solo se ven con la Tribu elegida; la elegida se recuerda y llega al poner la tribu', () => {
    const { world, p, map } = setup();
    const view = new SurfaceView();
    view.enter(p);
    const placed: PlaceOptions[] = [];
    const actions = {
      close: () => undefined,
      paint: () => undefined,
      placeLife: (_p: unknown, _k: string, _t: number, o: PlaceOptions) => placed.push(o),
    };
    const frame = () => {
      const ui = new UiFrame();
      view.draw(fakeCtx(), ui, world, rules, 0, 0, actions);
      return ui;
    };
    expect(frame().buttons.some((b) => b.id.startsWith('surface:personality:'))).toBe(false);
    view.tool = 'tribe';
    let ui = frame();
    ui.buttons.find((b) => b.id === 'surface:personality:expansive')!.onPress!();
    expect(view.personality).toBe('expansive');
    // Poner la tribu en una casilla de tierra con un toque.
    ui = frame();
    const land = map.rel.findIndex((h) => h >= 0);
    expect(land).toBeGreaterThanOrEqual(0);
    const drag = ui.draggables.find((d) => d.id === 'surface:map')!;
    drag.onTap(10, 128);
    expect(placed.at(-1)).toEqual({ personality: 'expansive' });
    // Al azar no manda personalidad.
    ui.buttons.find((b) => b.id === 'surface:personality:random')!.onPress!();
    frame()
      .draggables.find((d) => d.id === 'surface:map')!
      .onTap(10, 128);
    expect(placed.at(-1)).toEqual({});
  });
});
