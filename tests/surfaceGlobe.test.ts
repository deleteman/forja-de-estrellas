// Vista de globo (opcional de la fase 5, render/surfaceGlobe.ts): el mapa proyectado en un círculo
// que gira. La ida y la vuelta entre pantalla y casilla cuadran, así que tocar, pintar y girar
// funcionan igual que en el mapa plano.
import { describe, expect, it } from 'vitest';
import { rules } from '../src/rules/config';
import { COMPOSITION_LENGTH } from '../src/rules/groups';
import { SurfaceView } from '../src/render/screens/surfaceView';
import {
  drawGlobe,
  globeFrame,
  globePoint,
  globeScreen,
  globeTile,
} from '../src/render/surfaceGlobe';
import { UiFrame } from '../src/render/ui/widgets';
import { VIEW_W } from '../src/render/screen';
import { formPlanets } from '../src/sim/planets';
import { addStar, createWorld, drainEvents } from '../src/sim/world';

const COLS = rules.surface.cols;
const ROWS = rules.surface.rows;
const G = { cx: 200, cy: 128, r: 100 };

describe('proyección', () => {
  it('el centro del globo es la columna de frente en el ecuador; el norte, arriba', () => {
    const [x, y] = globePoint(G.cx, G.cy, G, 50, COLS, ROWS)!;
    expect(x).toBeCloseTo(50, 5);
    expect(y).toBeCloseTo(ROWS / 2, 5);
    expect(globePoint(G.cx, G.cy - G.r + 0.01, G, 50, COLS, ROWS)![1]).toBeLessThan(1);
    expect(globePoint(G.cx, G.cy + G.r - 0.01, G, 50, COLS, ROWS)![1]).toBeGreaterThan(ROWS - 1);
    // Fuera del círculo, nada.
    expect(globePoint(G.cx + G.r + 1, G.cy, G, 50, COLS, ROWS)).toBeNull();
    expect(globeTile(0, 0, G, 50, COLS, ROWS)).toBeNull();
  });

  it('ida y vuelta: cada casilla de la cara visible vuelve a sí misma', () => {
    const center = 120;
    let checked = 0;
    for (let j = 4; j < ROWS - 4; j += 3) {
      for (let i = 0; i < COLS; i += 5) {
        const p = globeScreen(i + 0.5, j + 0.5, G, center, COLS, ROWS);
        if (!p) continue;
        // Lejos del borde, donde un píxel no salta de casilla.
        if (Math.hypot(p[0] - G.cx, p[1] - G.cy) > G.r * 0.85) continue;
        expect(globeTile(p[0], p[1], G, center, COLS, ROWS)).toBe(j * COLS + i);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(100);
  });

  it('la cara de atrás no se ve y da la vuelta por el borde del mapa', () => {
    expect(globeScreen(10, ROWS / 2, G, 10 + COLS / 2, COLS, ROWS)).toBeNull();
    // Con la columna 0 de frente, la última queda justo a su izquierda.
    const p = globeScreen(COLS - 0.5, ROWS / 2, G, 0, COLS, ROWS)!;
    expect(p[0]).toBeLessThan(G.cx);
    expect(p[0]).toBeGreaterThan(G.cx - 5);
  });

  it('en Node no hay lienzo y no se dibuja (el mapa plano sigue)', () => {
    const colors = new Array(COLS * ROWS).fill('#336699');
    expect(drawGlobe({} as CanvasRenderingContext2D, colors, COLS, ROWS, G, 0, () => false)).toBe(
      false,
    );
  });
});

describe('en la vista de superficie', () => {
  function setup() {
    const world = createWorld(rules, 3);
    const c = new Array<number>(COMPOSITION_LENGTH).fill(0);
    c[0] = 70;
    const s = addStar(world, { mass: 1, x: 40, y: 30, composition: c }, rules);
    const p = formPlanets(world, rules, s, 1)[0]!;
    p.cls = 'rocky';
    p.type = 'ocean';
    p.bars = { iron: 0.1, rock: 0.4, water: 0.12, gases: 0.2, carbon: 0.18 };
    drainEvents(world);
    return { world, p };
  }
  const ctx = new Proxy({} as Record<string | symbol, unknown>, {
    get: (t, k) => (k in t ? t[k] : () => undefined),
    set: (t, k, v) => ((t[k] = v), true),
  }) as unknown as CanvasRenderingContext2D;

  it('el botón Globo va junto a Atrás y no tapa los datos del planeta de arriba a la izquierda', () => {
    const { world, p } = setup();
    const view = new SurfaceView();
    view.enter(p);
    const ui = new UiFrame();
    view.draw(ctx, ui, world, rules, 0, 0, { close: () => undefined });
    const globe = ui.buttons.find((b) => b.id === 'surface:globe')!;
    const back = ui.buttons.find((b) => b.id === 'surface:back')!;
    expect(ui.buttons.some((b) => b.id === 'surface:zoom')).toBe(false);
    expect(globe.y).toBe(back.y);
    expect(globe.x).toBeGreaterThanOrEqual(back.x + back.w);
    // El cuadro de datos (nombre y hasta cinco líneas desde y = 48) acaba antes de y = 100.
    for (const b of ui.buttons.filter((x) => x.x < 60 && x.id.startsWith('surface:'))) {
      expect(b.y).toBeGreaterThanOrEqual(100);
    }
  });

  it('el botón Globo lo cambia, y en el globo arrastrar gira y pintar va a la casilla de debajo', () => {
    const { world, p } = setup();
    const view = new SurfaceView();
    view.enter(p);
    let ui = new UiFrame();
    view.draw(ctx, ui, world, rules, 0, 0, { close: () => undefined });
    ui.buttons.find((b) => b.id === 'surface:globe')!.onPress();
    expect(view.globe).toBe(true);
    const painted: number[][] = [];
    ui = new UiFrame();
    view.tool = 'forest';
    view.draw(ctx, ui, world, rules, 0, 0, {
      close: () => undefined,
      paint: (_p, _t, tiles) => painted.push(tiles),
    });
    const g = globeFrame();
    const center = (view.scroll + VIEW_W / (2 * view.cell)) % COLS;
    const map = ui.draggables.find((d) => d.id === 'surface:map')!;
    map.onTap(g.cx, g.cy);
    expect(painted[0]).toContain(globeTile(g.cx, g.cy, g, center, COLS, ROWS));
    // Con Mover, arrastrar de un lado al otro del globo da media vuelta.
    view.tool = 'pan';
    ui = new UiFrame();
    view.draw(ctx, ui, world, rules, 0, 0, { close: () => undefined });
    const before = view.scroll;
    const drag = ui.draggables.find((d) => d.id === 'surface:map')!;
    drag.onDrag!(g.cx + g.r, g.cy);
    drag.onDrag!(g.cx - g.r, g.cy);
    drag.onDrop!(g.cx - g.r, g.cy);
    const turned = (((view.scroll - before) % COLS) + COLS) % COLS;
    expect(turned).toBeCloseTo(COLS / 2, 3);
  });
});
