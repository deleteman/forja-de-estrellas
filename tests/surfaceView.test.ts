// Fase 5, sesión 2: la superficie de cada planeta sale de una semilla fija de la partida, sus
// ediciones se guardan, y la vista (girar, zoom, día y noche, repintar solo si cambia).
import { describe, expect, it } from 'vitest';
import { rules } from '../src/rules/config';
import { COMPOSITION_LENGTH } from '../src/rules/groups';
import { SEA, generateSurface } from '../src/rules/surface';
import { VIEW_H, VIEW_W } from '../src/render/screen';
import {
  SurfaceView,
  isNightAt,
  nightStart,
  surfaceLayout,
  tileAt,
  tilePoint,
  wrapCols,
} from '../src/render/screens/surfaceView';
import { UiFrame } from '../src/render/ui/widgets';
import { deserialize, serialize } from '../src/save/serialize';
import type { Body } from '../src/sim/bodies';
import { nextRandom } from '../src/sim/rng';
import { formPlanets, type Planet } from '../src/sim/planets';
import { planetSurface, surfaceInputOf, surfaceKey } from '../src/sim/surface';
import { addStar, createWorld, drainEvents, type World } from '../src/sim/world';

const tracker = { unlocked: [], seen: [], years: {} };

function withPlanet(seed = 3): { world: World; s: Body; p: Planet } {
  const world = createWorld(rules, seed);
  const composition = new Array<number>(COMPOSITION_LENGTH).fill(0);
  composition[0] = 70;
  composition[3] = 10;
  composition[4] = 10;
  const s = addStar(world, { mass: 1, x: 40, y: 30, composition }, rules);
  const p = formPlanets(world, rules, s, 1)[0]!;
  p.cls = 'rocky';
  p.type = 'ocean';
  p.bars = { iron: 0.1, rock: 0.4, water: 0.12, gases: 0.2, carbon: 0.18 };
  drainEvents(world);
  return { world, s, p };
}

/** Un contexto falso: acepta cualquier llamada y apunta los colores con que se pinta. */
function fakeCtx(): { ctx: CanvasRenderingContext2D; fills: string[] } {
  const fills: string[] = [];
  const state: Record<string | symbol, unknown> = { fillStyle: '', imageSmoothingEnabled: true };
  const ctx = new Proxy(state, {
    get(target, key) {
      if (key in target) return target[key];
      if (key === 'fillRect') return () => fills.push(String(target.fillStyle));
      if (key === 'createImageData' || key === 'getImageData') {
        return (...a: number[]) => {
          const [w, h] = a.length > 2 ? [a[2]!, a[3]!] : [a[0]!, a[1]!];
          return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) };
        };
      }
      return () => undefined;
    },
    set(target, key, value) {
      target[key] = value;
      return true;
    },
  });
  return { ctx: ctx as unknown as CanvasRenderingContext2D, fills };
}

describe('la superficie de un planeta', () => {
  it('sale de la semilla fija de la partida, no del azar que avanza', () => {
    const { world, s, p } = withPlanet();
    const before = planetSurface(world, rules, p, s);
    for (let i = 0; i < 50; i++) nextRandom(world.rng);
    expect(planetSurface(world, rules, p, s)).toEqual(before);
  });

  it('la clave del mapa cambia con el agua o las ediciones, y no si no cambia nada', () => {
    const { world, s, p } = withPlanet();
    const key = surfaceKey(surfaceInputOf(world, rules, p, s));
    expect(surfaceKey(surfaceInputOf(world, rules, p, s))).toBe(key);
    p.bars = { ...p.bars, water: 0.2 };
    const wetter = surfaceKey(surfaceInputOf(world, rules, p, s));
    expect(wetter).not.toBe(key);
    p.surface = { 10: SEA };
    expect(surfaceKey(surfaceInputOf(world, rules, p, s))).not.toBe(wetter);
  });

  it('el mismo planeta da el mismo mapa tras guardar y cargar, con sus ediciones', () => {
    const { world, s, p } = withPlanet();
    p.surface = { 5: SEA, 6: 'volcano', 300: 'land' };
    const map = planetSurface(world, rules, p, s);
    const loaded = deserialize(serialize(world, tracker, 0), rules)!;
    expect(loaded.world.mapSeed).toBe(world.mapSeed);
    const lp = loaded.world.planets.find((q) => q.id === p.id)!;
    expect(lp.surface).toEqual(p.surface);
    const ls = loaded.world.bodies.find((b) => b.id === s.id)!;
    expect(planetSurface(loaded.world, rules, lp, ls)).toEqual(map);
  });

  it('una partida de la versión 9 (fase 4) carga con semilla de mapa y sin ediciones', () => {
    const { world } = withPlanet(11);
    const v10 = JSON.parse(serialize(world, tracker, 0)) as Record<string, unknown>;
    const w = v10.world as Record<string, unknown>;
    delete w.mapSeed;
    const loaded = deserialize(JSON.stringify({ ...v10, version: 9 }), rules)!;
    expect(loaded).not.toBeNull();
    expect(loaded.world.mapSeed).toBe(w.seed);
    expect(loaded.world.planets).toHaveLength(1);
    expect(loaded.world.planets[0]!.surface).toBeUndefined();
  });
});

describe('vista de superficie', () => {
  const s = rules.surface;

  it('a ×1 el mapa cabe de alto y va centrado; a ×2 se mueve sin salirse', () => {
    const one = surfaceLayout(s.lod.minCell, s.cols, s.rows);
    expect(one.mapH).toBeLessThanOrEqual(VIEW_H);
    expect(one.top).toBe(Math.floor((VIEW_H - one.mapH) / 2));
    const two = surfaceLayout(2 * s.lod.minCell, s.cols, s.rows, 50);
    expect(two.top).toBe(0);
    const bottom = surfaceLayout(2 * s.lod.minCell, s.cols, s.rows, -9999);
    expect(bottom.top + bottom.mapH).toBe(VIEW_H);
  });

  it('el mapa da la vuelta: una columna de más es la primera', () => {
    expect(wrapCols(s.cols + 2, s.cols)).toBe(2);
    expect(wrapCols(-1, s.cols)).toBe(s.cols - 1);
    const layout = surfaceLayout(4, s.cols, s.rows);
    expect(tileAt(0, layout.top, layout, 0, s.cols, s.rows)).toBe(0);
    expect(tileAt(0, layout.top, layout, s.cols - 1, s.cols, s.rows)).toBe(s.cols - 1);
    expect(tileAt(0, layout.top - 1, layout, 0, s.cols, s.rows)).toBeNull();
  });

  it('medio planeta está de noche y la noche avanza con el tiempo', () => {
    const start = nightStart(0, rules, s.cols);
    let night = 0;
    for (let i = 0; i < s.cols; i++) if (isNightAt(i, start, s.cols)) night++;
    expect(night).toBe(s.cols / 2);
    expect(nightStart(s.daySeconds / 4, rules, s.cols)).toBeCloseTo(start + s.cols / 4, 5);
    expect(nightStart(s.daySeconds, rules, s.cols)).toBeCloseTo(start, 5);
  });

  it('el mapa solo se repinta cuando cambian sus casillas', async () => {
    const { world, p } = withPlanet();
    const view = new SurfaceView();
    view.enter(p);
    const mod = await import('../src/render/screens/surfaceView');
    const draw = () =>
      view.draw(fakeCtx().ctx, new UiFrame(), world, rules, 0, 0, { close: () => undefined });
    draw();
    const after = mod.surfacePaints;
    for (let i = 0; i < 10; i++) draw();
    expect(mod.surfacePaints).toBe(after);
    p.surface = { 0: SEA };
    draw();
    expect(mod.surfacePaints).toBe(after + 1);
  });

  it('con el suelo en Pixi, un cambio grande no pinta encima el mapa de colores de antes', () => {
    const { world, p } = withPlanet();
    const view = new SurfaceView();
    view.enter(p);
    view.baseElsewhere = true;
    const fillsAt = (clock: number) => {
      const { ctx, fills } = fakeCtx();
      view.draw(ctx, new UiFrame(), world, rules, clock, 0, { close: () => undefined });
      return fills.length;
    };
    fillsAt(0);
    const quiet = fillsAt(0.05);
    // Un tercio del mapa pasa a mar de golpe: en Canvas, el mapa de antes se fundiría encima.
    const edits: Record<number, string> = {};
    for (let k = 0; k < 6000; k++) edits[k] = SEA;
    p.surface = edits;
    fillsAt(0.1);
    const afterBig = fillsAt(0.2);
    // Sin el mapa de antes (miles de casillas), lo que se pinta encima es del mismo orden.
    expect(afterBig).toBeLessThan(quiet + 500);
  });

  it('con el suelo en Pixi, lo de encima tampoco se pinta aquí: va en el fotograma del suelo', () => {
    const { world, p } = withPlanet();
    const view = new SurfaceView();
    view.enter(p);
    const fills = (elsewhere: boolean) => {
      view.baseElsewhere = elsewhere;
      const { ctx, fills: f } = fakeCtx();
      view.draw(ctx, new UiFrame(), world, rules, 0, 0, { close: () => undefined });
      return f;
    };
    // La noche del Canvas (#000010) solo sale cuando el Canvas pinta el suelo.
    expect(fills(false)).toContain('#000010');
    expect(fills(true)).not.toContain('#000010');
    const base = view.baseFrame(world, rules, 0, 0)!;
    expect(base.overlay.scene).toBe(base.scene);
    expect(base.overlay.cell).toBe(base.cell);
    expect(base.globe).toBeNull();
  });

  it('la gente cuenta su edad con los años que aún no han dado un paso (world.year va a saltos)', () => {
    const { world, p } = withPlanet();
    const view = new SurfaceView();
    view.enter(p);
    world.year = 7000;
    view.pendingYears = 0;
    expect(view.baseFrame(world, rules, 0, 0)!.overlay.year).toBe(7000);
    // De cerca pasan días: el año del mundo no se mueve hasta stepYears, pero la gente sí envejece.
    view.pendingYears = 12.5;
    expect(view.baseFrame(world, rules, 0, 0)!.overlay.year).toBe(7012.5);
  });

  it('el fotograma del suelo dice si lleva tiles, y en globo dónde va y qué columna mira', () => {
    const { world, p } = withPlanet();
    const view = new SurfaceView();
    view.enter(p);
    const lod = rules.surface.lod;
    view.cell = lod.minCell;
    expect(view.baseFrame(world, rules, 0, 0)!.overlay.tiled).toBe(false);
    view.cell = lod.layers.tiles;
    expect(view.baseFrame(world, rules, 0, 0)!.overlay.tiled).toBe(true);
    view.globe = true;
    view.scroll = 10;
    const g = view.baseFrame(world, rules, 0, 0)!.globe!;
    expect(g.frame.r).toBeGreaterThan(0);
    expect(g.center).toBeCloseTo(wrapCols(10 + VIEW_W / (2 * lod.layers.tiles), rules.surface.cols));
    expect(g.night).toBeCloseTo(nightStart(0, rules, rules.surface.cols));
  });

  it('arrastrar gira el planeta; un toque dice qué hay en la casilla', () => {
    const { world, s: star, p } = withPlanet();
    const view = new SurfaceView();
    view.enter(p);
    const ui = new UiFrame();
    const { ctx, fills } = fakeCtx();
    view.draw(ctx, ui, world, rules, 0, 0, { close: () => undefined });
    const map = ui.draggables.find((d) => d.id === 'surface:map')!;
    map.onDrag!(100, 100);
    map.onDrag!(60, 100);
    map.onDrop!(60, 100);
    expect(view.scroll).toBeCloseTo(40 / rules.surface.lod.startCell, 5);
    // Tocar una casilla de mar: el globo enseña «Mar» (se pinta su fondo).
    const surface = planetSurface(world, rules, p, star);
    const layout = surfaceLayout(rules.surface.lod.startCell, surface.cols, surface.rows);
    map.onTap(VIEW_W / 2, layout.top + layout.mapH / 2);
    fills.length = 0;
    view.draw(ctx, new UiFrame(), world, rules, 1, 0, { close: () => undefined });
    expect(fills).toContain('#0a0c1c');
  });

  it('sin lupa: el pellizco y la rueda acercan la superficie dejando quieto lo de bajo el dedo', () => {
    const { world, p } = withPlanet();
    const view = new SurfaceView();
    view.enter(p);
    const ui = new UiFrame();
    view.draw(fakeCtx().ctx, ui, world, rules, 0, 0, { close: () => undefined });
    expect(ui.buttons.some((b) => b.id === 'surface:zoom')).toBe(false);
    const cam = view.zoomable()!;
    expect(cam).toBe(view);
    const { cols, rows, lod } = rules.surface;
    const at = (sx: number, sy: number) =>
      tilePoint(sx, sy, surfaceLayout(view.cell, cols, rows, view.panY), view.scroll, cols, rows)!;
    const before = at(150, 120);
    cam.zoomAt(150, 120, 11.3);
    expect(view.cell).toBeCloseTo(11.3);
    const after = at(150, 120);
    expect(after[0]).toBeCloseTo(before[0], 5);
    expect(after[1]).toBeCloseTo(before[1], 5);
    // Ni más cerca ni más lejos de lo que deja rules.json.
    cam.zoomAt(150, 120, 1e6);
    expect(view.cell).toBe(lod.maxCell);
    cam.zoomAt(150, 120, 0.01);
    expect(view.cell).toBe(lod.minCell);
    // Tan lejos pasa al globo, donde el pellizco sigue llegando (para volver al plano).
    expect(view.globe).toBe(true);
    expect(view.zoomable()).toBe(view);
    // Con una ficha abierta, el pellizco no hace nada aquí.
    view.historyOpen = true;
    expect(view.zoomable()).toBeNull();
  });

  it('con dos dedos se mueve la vista sin salirse del mapa de alto', () => {
    const { world, p } = withPlanet();
    const view = new SurfaceView();
    view.enter(p);
    view.draw(fakeCtx().ctx, new UiFrame(), world, rules, 0, 0, { close: () => undefined });
    view.zoomAt(VIEW_W / 2, VIEW_H / 2, 16);
    view.panBy(-32, 0);
    const s0 = view.scroll;
    view.panBy(-32, 0);
    expect(view.scroll).toBeCloseTo(wrapCols(s0 + 2, rules.surface.cols), 5);
    view.panBy(0, 1e5);
    expect(view.panY).toBe(0);
    view.panBy(0, -1e6);
    expect(view.panY + rules.surface.rows * 16).toBe(VIEW_H);
  });

  it('si el planeta desaparece, la vista se cierra sola', () => {
    const { world, p } = withPlanet();
    const view = new SurfaceView();
    view.enter(p);
    world.planets = [];
    let closed = false;
    view.draw(fakeCtx().ctx, new UiFrame(), world, rules, 0, 0, { close: () => (closed = true) });
    expect(closed).toBe(true);
  });

  it('doble toque sobre un planeta en la vista de sistema entra en su superficie', async () => {
    const { SystemView } = await import('../src/render/screens/systemView');
    const { world, s: star, p } = withPlanet();
    const system = new SystemView();
    system.enter(star);
    const taps: string[] = [];
    // La estrella se dibuja con un sprite en un lienzo: en Node hace falta uno de mentira.
    const g = globalThis as { document?: unknown };
    const hadDocument = 'document' in g;
    g.document ??= {
      createElement: () => ({ width: 0, height: 0, getContext: () => fakeCtx().ctx }),
    };
    const tapAt = (clock: number) => {
      const ui = new UiFrame();
      system.draw(fakeCtx().ctx, ui, world, rules, clock, 0, false, {
        tapPlanet: () => taps.push('ficha'),
        openSurface: () => taps.push('superficie'),
        tapStar: () => undefined,
        openStar: () => undefined,
        dropPlanet: () => undefined,
        canDrag: () => false,
        close: () => undefined,
      });
      ui.draggables.find((d) => d.id === `planet:${p.id}`)!.onTap();
    };
    try {
      tapAt(1);
      tapAt(1.2);
      tapAt(5);
    } finally {
      if (!hadDocument) delete g.document;
    }
    expect(taps).toEqual(['ficha', 'superficie', 'ficha']);
  });

  it('un gigante se ve como bandas', () => {
    const { world, s: star, p } = withPlanet();
    p.cls = 'giant';
    p.type = 'gas_giant';
    expect(planetSurface(world, rules, p, star).banded).toBe(true);
    expect(generateSurface(surfaceInputOf(world, rules, p, star), rules.surface).seaCount).toBe(0);
  });
});
