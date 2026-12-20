// Tocar a alguien con Mover abre su ficha y nada más: el globo de la casilla (retrato de la raza,
// nombre y oficio) repetía lo que la ficha ya enseña entera. Abrirla cuenta para Dios cotilla y
// tocar un animal domesticado, para Pastor (`actions.extra`).
import { describe, expect, it } from 'vitest';
import { rules } from '../src/rules/config';
import { SurfaceView } from '../src/render/screens/surfaceView';
import { buildTownsWorld, townsCapital, townsStart } from '../src/render/perf/townsScene';
import { personNear, shownCrowds } from '../src/render/surface/people';
import { animalNear } from '../src/render/surface/fauna';
import type { SurfaceScene } from '../src/render/surfaceScene';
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
    const extra: string[] = [];
    const actions = { close: () => undefined, extra: (type: string) => extra.push(type) };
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
    // El logro Dios cotilla.
    expect(extra).toEqual(['person_opened']);
  });

  it('tocar un animal domesticado de un pueblo lo cuenta (logro Pastor)', () => {
    const { world, planets } = buildTownsWorld(rules);
    const start = townsStart(planets, null)!;
    const capital = townsCapital(world, rules, start.planetId)!;
    const view = new SurfaceView();
    view.enter(findPlanet(world, start.planetId)!);
    view.cell = 64;
    view.scroll = capital.col - VIEW_W / (2 * view.cell);
    view.panY = VIEW_H / 2 - capital.row * view.cell;
    const extra: Array<{ type: string; data?: Record<string, unknown> }> = [];
    const actions = {
      close: () => undefined,
      extra: (type: string, data?: Record<string, unknown>) => extra.push({ type, data }),
    };
    let ui = new UiFrame();
    for (let i = 0; i < 3; i++) {
      ui = new UiFrame();
      view.draw(fakeCtx(), ui, world, rules, i, i, actions);
    }
    // Buscar en la pantalla un animal domesticado y tocarlo.
    const scene = (view as unknown as { painted: { scene: SurfaceScene } }).painted.scene;
    let hit: [number, number] | null = null;
    for (let sy = 0; sy < VIEW_H && !hit; sy += 2) {
      for (let sx = 0; sx < VIEW_W && !hit; sx += 2) {
        const x = view.scroll + sx / view.cell;
        const y = (sy - view.panY) / view.cell;
        const a = animalNear(scene, x, y, 0.1);
        if (a?.group.tame && !personNear(scene, x, y, Math.max(0.8, 8 / view.cell))) hit = [sx, sy];
      }
    }
    expect(hit).not.toBeNull();
    ui.draggables.find((d) => d.id === 'surface:map')!.onTap(hit![0], hit![1]);
    expect(extra.map((e) => e.type)).toEqual(['tame_seen']);
    expect(extra[0]!.data?.planetId).toBe(start.planetId);
  });
});
