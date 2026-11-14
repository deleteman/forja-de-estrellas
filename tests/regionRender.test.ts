// La región con el Painter: la tabla de efectos cubre los eventos del contrato de paridad, cada
// fase de estrella tiene su aspecto, el gas solo rehace las celdas que cambian y las capas dibujan
// lo mismo pase lo que pase por debajo (Canvas o Pixi).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import starsJson from '../data/stars.json';
import { rules } from '../src/rules/config';
import { COMPOSITION_LENGTH } from '../src/rules/groups';
import { Background } from '../src/render/background';
import { Camera } from '../src/render/camera';
import { CanvasPainter } from '../src/render/canvas/CanvasPainter';
import { Effects } from '../src/render/fx/Effects';
import { EFFECTS, EFFECT_TABLE, effectTable } from '../src/render/fx/registry';
import { GasTiles, cellNoise, gasColor, gasIsFar, gasStops } from '../src/render/gasLayer';
import { addComposition, cellKey } from '../src/sim/gas';
import { GridOverlay } from '../src/render/gridLayer';
import type { Painter } from '../src/render/painter';
import { RecordingPainter } from './helpers/recordingPainter';
import { BODY_LOOKS } from '../src/render/region/bodies/registry';
import { drawRegion } from '../src/render/region/drawRegion';
import { drawStar } from '../src/render/starLayer';
import type { Body, Phase } from '../src/sim/bodies';
import type { SimEvent } from '../src/sim/events';
import { addStar, createWorld } from '../src/sim/world';

/** Los tipos de evento que el contrato de paridad dice que tienen efecto en el mapa. */
function documentedEffectEvents(): string[] {
  const doc = readFileSync(new URL('../docs/render-paridad.md', import.meta.url), 'utf8');
  const start = doc.indexOf('### Efectos por evento');
  const section = doc.slice(start, doc.indexOf('\n## ', start));
  return [...section.matchAll(/`([a-z_]+)`/g)].map((m) => m[1]!);
}

const at = (type: string, extra: Record<string, unknown> = {}): SimEvent =>
  ({ type, year: 0, x: 40, y: 30, mass: 12, ...extra }) as SimEvent;

describe('tabla de efectos', () => {
  it('tiene exactamente un efecto por cada evento del contrato de paridad', () => {
    const documented = documentedEffectEvents();
    expect(documented.length).toBeGreaterThan(10);
    expect([...EFFECT_TABLE.keys()].sort()).toEqual([...documented].sort());
  });

  it('un evento con dos efectos es un error', () => {
    expect(() => effectTable([...EFFECTS, EFFECTS[0]!])).toThrow(/dos efectos/);
  });

  it('cada evento pone algo en marcha que se ve', () => {
    for (const type of EFFECT_TABLE.keys()) {
      const fx = new Effects(rules);
      fx.onEvent(at(type, { dx: 1, dy: 0, length: 10 }));
      fx.update(0.05);
      const p = new RecordingPainter();
      const camera = new Camera(rules.map.cols, rules.map.rows);
      fx.draw(p, camera);
      expect(p.total, type).toBeGreaterThan(0);
    }
  });

  it('un evento sin posición o sin efecto no hace nada', () => {
    const fx = new Effects(rules);
    fx.onEvent({ type: 'supernova', year: 0 } as SimEvent);
    fx.onEvent(at('star_named'));
    expect(fx.active).toBe(0);
  });

  it('la supernova sacude la pantalla y se apaga sola', () => {
    const fx = new Effects(rules);
    fx.onEvent(at('supernova'));
    expect(fx.shakeOffset(0.01)).not.toEqual([0, 0]);
    for (let i = 0; i < 100; i++) fx.update(0.05);
    expect(fx.active).toBe(0);
    expect(fx.shakeOffset(1)).toEqual([0, 0]);
  });
});

describe('aspecto de cada fase', () => {
  const phases = Object.keys(starsJson.phases) as Phase[];

  it('cada fase de data/stars.json tiene su estrategia', () => {
    for (const phase of phases) expect(BODY_LOOKS[phase], phase).toBeTypeOf('function');
  });

  it('cada fase dibuja algo en su sitio', () => {
    const world = createWorld(rules, 1);
    const star = addStar(
      world,
      { mass: 1, x: 40, y: 30, composition: new Array(COMPOSITION_LENGTH).fill(0) },
      rules,
    );
    const camera = { toScreen: () => [100, 50] as [number, number], cellPx: 4 };
    for (const phase of phases) {
      const p = new RecordingPainter();
      drawStar(p, camera, { ...star, phase } as Body, rules, 0.3);
      expect(p.total, phase).toBeGreaterThan(0);
      for (const s of p.stars) {
        expect(s.cx).toBe(100);
        expect(s.cy).toBe(50);
      }
    }
  });

  it('el agujero negro es un disco negro con su anillo', () => {
    const p = new RecordingPainter();
    const camera = { toScreen: () => [100, 50] as [number, number], cellPx: 4 };
    drawStar(
      p,
      camera,
      { x: 0, y: 0, mass: 10, phase: 'black_hole', type: 'blue_giant' } as Body,
      rules,
      0,
    );
    expect(p.rects.some((r) => r.color === '#000000' && r.w > 1)).toBe(true);
    expect(p.stars).toHaveLength(1);
  });

  it('la que funde hierro parpadea en blanco', () => {
    const camera = { toScreen: () => [0, 0] as [number, number], cellPx: 4 };
    const body = { x: 0, y: 0, mass: 20, phase: 'iron_flash', type: 'blue_giant' } as Body;
    const colors = [0, 0.125].map((t) => {
      const p = new RecordingPainter();
      drawStar(p, camera, body, rules, t);
      return p.stars[0]!.spec.color;
    });
    expect(colors).toContain('#ffffff');
    expect(new Set(colors).size).toBe(2);
  });
});

describe('gas', () => {
  const H = [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];

  it('la primera vez rehace las celdas de cada trozo con gas, luego ninguna si nada cambia', () => {
    const world = createWorld(rules, 1);
    const tiles = new GasTiles(world.gas);
    expect(tiles.update()).toBe(0);
    addComposition(world.gas, cellKey(12, 10), H);
    addComposition(world.gas, cellKey(70, 50), H);
    const s = world.gas.size;
    expect(tiles.update()).toBe(2 * s * s);
    expect(tiles.visible).toHaveLength(2);
    expect(tiles.update()).toBe(0);
  });

  it('solo rehace las celdas que cambian', () => {
    const world = createWorld(rules, 1);
    const gas = world.gas;
    addComposition(gas, cellKey(12, 10), [0.1]);
    addComposition(gas, cellKey(30, 20), [0.1]);
    const tiles = new GasTiles(gas);
    tiles.update();
    addComposition(gas, cellKey(12, 10), [1.5]);
    addComposition(gas, cellKey(30, 20), [0.4, 0, 0, 0.4]);
    expect(tiles.update()).toBe(2);
    const t = tiles.visible[0]!;
    // Dentro de la tesela, la celda va en (y − y0) × size + (x − x0).
    expect(t.data[(10 * gas.size + 12) * 4 + 3]).toBeGreaterThan(0);
    // Más metal en una celda ya pintada: solo esa.
    addComposition(gas, cellKey(30, 20), [0, 0, 0, 0.2]);
    expect(tiles.update()).toBe(1);
  });

  it('solo pinta los trozos que se ven, y olvida los que desaparecen', () => {
    const world = createWorld(rules, 1);
    const gas = world.gas;
    addComposition(gas, cellKey(5, 5), H);
    addComposition(gas, cellKey(70, 50), H);
    const tiles = new GasTiles(gas);
    tiles.update({ x0: 0, y0: 0, x1: 20, y1: 20 });
    expect(tiles.visible.map((t) => t.chunk.x0)).toEqual([0]);
    gas.chunks.clear();
    gas.last = null;
    tiles.update();
    expect(tiles.removed).toHaveLength(1);
    expect(tiles.tiles.size).toBe(0);
  });

  it('de lejos, cada trozo es un cuadrado de su color medio', () => {
    const world = createWorld(rules, 1);
    addComposition(world.gas, cellKey(5, 5), [3]);
    const tiles = new GasTiles(world.gas);
    const far = tiles.farTiles({ x0: -1000, y0: -1000, x1: 1000, y1: 1000 });
    expect(far).toHaveLength(1);
    expect(far[0]!.far!.alpha).toBeGreaterThan(0);
    const cam = new Camera(128, 96, true);
    cam.zoomAt(0, 0, 0.01);
    expect(gasIsFar(world.gas, cam)).toBe(true);
    expect(gasIsFar(world.gas, new Camera(96, 64))).toBe(false);
  });

  it('el gas fino nunca se ve más oscuro que el espacio (alfa sin multiplicar dos veces)', () => {
    const world = createWorld(rules, 1);
    const bg = [21, 19, 31];
    for (const [k, d] of [0.004, 0.02, 0.1, 0.5, 3].entries()) {
      addComposition(world.gas, cellKey(k * 2, 0), [d]);
    }
    const tiles = new GasTiles(world.gas);
    tiles.update();
    const data = tiles.visible[0]!.data;
    for (let k = 0; k < 5; k++) {
      const p = k * 2 * 4;
      const a = data[p + 3]! / 255;
      if (a === 0) continue;
      for (let ch = 0; ch < 3; ch++) {
        const over = data[p + ch]! * a + bg[ch]! * (1 - a);
        expect(over, `celda ${k}, canal ${ch}`).toBeGreaterThanOrEqual(bg[ch]! - 0.5);
      }
    }
  });

  it('el ruido de cada celda es fijo y vale en negativo', () => {
    expect(cellNoise(-5, 7)).toBe(cellNoise(-5, 7));
    for (const [x, y] of [[0, 0], [-300, 2], [9, -9]] as const) {
      expect(cellNoise(x, y)).toBeGreaterThanOrEqual(0.85);
      expect(cellNoise(x, y)).toBeLessThanOrEqual(1.15);
    }
  });

  it('los colores de la niebla se pueden cambiar (Pixi usa los de su paleta)', () => {
    const stops = gasStops('#000000', '#808080', '#ffffff');
    expect(gasColor(0, stops)).toEqual([0, 0, 0]);
    expect(gasColor(1, stops)).toEqual([255, 255, 255]);
  });
});

describe('drawRegion', () => {
  function frame(p: Painter) {
    const world = createWorld(rules, 3);
    addStar(
      world,
      { mass: 1, x: 40, y: 30, composition: new Array(COMPOSITION_LENGTH).fill(0) },
      rules,
    );
    const effects = new Effects(rules);
    effects.onEvent(at('star_born'));
    const grid = new GridOverlay();
    grid.toggle();
    drawRegion(p, {
      world,
      rules,
      camera: new Camera(rules.map.cols, rules.map.rows),
      clock: 1,
      orbitClock: 1,
      layers: { background: new Background(), grid, effects },
    });
  }

  it('dibuja fondo, gas, grilla, estrellas y efectos', () => {
    const p = new RecordingPainter();
    frame(p);
    expect(p.gasCalls).toBe(1);
    expect(p.stars.length).toBeGreaterThanOrEqual(1);
    // El fondo es el primer rectángulo y tapa la pantalla.
    expect(p.rects[0]!.x).toBe(0);
    expect(p.rects[0]!.y).toBe(0);
    expect(p.rects.length).toBeGreaterThan(100);
  });

  it('con el Canvas hace las llamadas de siempre (fillRect con su color y alfa)', () => {
    const fills: Array<[string, number]> = [];
    const state: Record<string, unknown> = { fillStyle: '', globalAlpha: 1 };
    const ctx = new Proxy(state, {
      get(t, k) {
        if (typeof k === 'string' && k in t) return t[k];
        if (k === 'fillRect') return () => fills.push([String(t.fillStyle), Number(t.globalAlpha)]);
        return () => undefined;
      },
      set: (t, k, v) => ((t[k as string] = v), true),
    }) as unknown as CanvasRenderingContext2D;
    // Los sprites de estrella se pintan en un lienzo aparte: basta con uno de mentira.
    const g = globalThis as { document?: unknown };
    const hadDocument = 'document' in g;
    g.document ??= {
      createElement: () => ({
        width: 0,
        height: 0,
        getContext: () => ({
          createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }),
          putImageData: () => undefined,
        }),
      }),
    };
    try {
      const canvas = new RecordingPainter();
      frame(canvas);
      frame(new CanvasPainter(ctx));
      // Mismo número de rectángulos, con los mismos colores, en el mismo orden.
      expect(fills.map((f) => f[0])).toEqual(canvas.rects.map((r) => r.color));
      expect(fills.map((f) => f[1])).toEqual(canvas.rects.map((r) => r.alpha));
    } finally {
      if (!hadDocument) delete g.document;
    }
  });
});
