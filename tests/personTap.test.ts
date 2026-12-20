// Tocar a alguien con Mover abre su ficha y nada más: el globo de la casilla (retrato de la raza,
// nombre y oficio) repetía lo que la ficha ya enseña entera.
import { describe, expect, it } from 'vitest';
import { rules } from '../src/rules/config';
import { SurfaceView } from '../src/render/screens/surfaceView';
import { buildTownsWorld, townsCapital, townsStart } from '../src/render/perf/townsScene';
import { shownCrowds } from '../src/render/surface/people';
import { VIEW_H, VIEW_W } from '../src/render/screen';
import { UiFrame } from '../src/render/ui/widgets';
import { findPlanet } from '../src/sim/planets';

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
      if (k === 'measureText') return () => ({ width: 0 });
      return () => undefined;
    },
    set: (t, k, v) => ((t[k] = v), true),
  }) as unknown as CanvasRenderingContext2D;
}

type Peek = { person: unknown; tip: unknown };

describe('tocar a una persona', () => {
  it('abre su ficha sin el globo de la casilla', () => {
    const { world, planets } = buildTownsWorld(rules);
    const start = townsStart(planets, null)!;
    const capital = townsCapital(world, rules, start.planetId)!;
    const view = new SurfaceView();
    view.enter(findPlanet(world, start.planetId)!);
    view.cell = 64;
    view.scroll = capital.col - VIEW_W / (2 * view.cell);
    view.panY = VIEW_H / 2 - capital.row * view.cell;
    const actions = { close: () => undefined };
    let ui = new UiFrame();
    for (let i = 0; i < 3; i++) {
      ui = new UiFrame();
      view.draw(fakeCtx(), ui, world, rules, i, i, actions);
    }
    // Alguien de la capital que esté fuera de casa, y dónde cae en la pantalla.
    const shown = shownCrowds().find((c) => c.crowd.people.some((p) => !p.inside && p.cell >= 0));
    expect(shown).toBeDefined();
    const { crowd, tile } = shown!;
    const p = crowd.people.find((q, i) => i < crowd.active && !q.inside && q.cell >= 0)!;
    const cols = rules.surface.cols;
    const sub = crowd.paths.plan.sub;
    const [px, py] = crowd.paths.center(p.cell);
    const x = (tile % cols) + px / sub;
    const y = Math.floor(tile / cols) + py / sub;
    const sx = (x - view.scroll) * view.cell;
    const sy = view.panY + y * view.cell;
    ui.draggables.find((d) => d.id === 'surface:map')!.onTap(sx, sy);
    const peek = view as unknown as Peek;
    expect(peek.person).not.toBeNull();
    expect(peek.tip).toBeNull();
  });
});
