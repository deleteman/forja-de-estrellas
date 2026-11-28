// Poderes del dios con las catástrofes (fase 9, anexo 1 § 5): el pincel Volcán pulsado 2 segundos
// sobre una montaña la hace estallar, y un cinturón tirado al agujero o juntado en un planeta con
// Atraer deja de soltar asteroides.
import { describe, expect, it } from 'vitest';
import { rules } from '../src/rules/config';
import { COMPOSITION_LENGTH } from '../src/rules/groups';
import { tileLevel } from '../src/rules/surface';
import { SUPERVOLCANO_HOLD_SECONDS } from '../src/input/surfaceTools';
import { attract } from '../src/input/powers/attract';
import { cool, heat } from '../src/input/powers/heat';
import { swallow } from '../src/input/powers/swallow';
import type { PowerEnv } from '../src/input/powers/types';
import { BELT_FX_SECONDS, BeltFx, goneDot } from '../src/render/beltFx';
import type { PixelCtx } from '../src/render/painter';
import { SurfaceView } from '../src/render/screens/surfaceView';
import { historyText } from '../src/render/ui/planetHistory';
import { UiFrame } from '../src/render/ui/widgets';
import type { Body } from '../src/sim/bodies';
import { gatherBelt, throwBeltIntoBlackHole } from '../src/sim/beltPowers';
import { evaluateClimate } from '../src/sim/climate';
import { beltImpact } from '../src/sim/natural/beltImpact';
import { godEruption } from '../src/sim/natural/supervolcano';
import {
  formPlanets,
  planetClimate,
  reclassify,
  thresholdClimateC,
  type Belt,
  type Planet,
} from '../src/sim/planets';
import { planetSurface } from '../src/sim/surface';
import { addStar, createWorld, drainEvents, type World } from '../src/sim/world';

const ALL = [1, 6, 7, 8, 13, 14, 15, 16, 22, 26, 29, 47, 50, 57, 78, 79, 92];

function setup(): { world: World; star: Body; p: Planet } {
  const world = createWorld(rules, 4);
  const c = new Array<number>(COMPOSITION_LENGTH).fill(0);
  c[0] = 70;
  const star = addStar(world, { mass: 1, x: 40, y: 30, composition: c }, rules);
  const p = formPlanets(world, rules, star, 1)[0]!;
  p.cls = 'rocky';
  p.distance = 1;
  p.heat = 0;
  p.mass = 1;
  p.bars = { iron: 0.2, rock: 0.5, water: 0.12, gases: 0.16, carbon: 0.02 };
  p.elements = [...ALL];
  reclassify(world, rules, p, star);
  drainEvents(world);
  return { world, star, p };
}

function belt(world: World, star: Body, elements = [28]): Belt {
  const b: Belt = {
    id: 900,
    hostId: star.id,
    distance: 1,
    angle: 0,
    bars: { iron: 0.7, rock: 0.3, water: 0, gases: 0, carbon: 0 },
    elements,
    bornYear: world.year,
  };
  world.belts.push(b);
  return b;
}

function blackHole(world: World): Body {
  const c = new Array<number>(COMPOSITION_LENGTH).fill(0);
  c[0] = 70;
  const bh = addStar(world, { mass: 10, x: 70, y: 30, composition: c }, rules);
  bh.phase = 'black_hole';
  return bh;
}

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

function env(world: World, notes: string[] = []): PowerEnv {
  return { world, rules, notify: (t: string) => notes.push(t) } as unknown as PowerEnv;
}

describe('supervolcán con el pincel Volcán', () => {
  it('el dios solo lo provoca sobre una montaña, y el evento dice que fue él', () => {
    const { world, star, p } = setup();
    const map = planetSurface(world, rules, p, star);
    const plain = map.rel.findIndex((r) => tileLevel(r, rules.surface) === 'plain');
    const mountain = map.rel.findIndex((r) => tileLevel(r, rules.surface) === 'mountain');
    expect(godEruption(world, rules, p, star, plain)).toBe(false);
    expect(godEruption(world, rules, p, star, mountain)).toBe(true);
    expect(drainEvents(world).find((e) => e.type === 'supervolcano')).toMatchObject({
      god: true,
      tile: mountain,
    });
  });

  it('pulsado 2 segundos sobre una montaña estalla una vez; al soltar no pinta además', () => {
    const { world, p } = setup();
    const draw = (view: SurfaceView, calls: number[], painted: number[]) => {
      const ui = new UiFrame();
      view.draw(fakeCtx(), ui, world, rules, 0, 0, {
        close: () => {},
        paint: () => painted.push(1),
        supervolcano: (_p, tile) => calls.push(tile),
      });
      return ui.draggables.find((d) => d.id === 'surface:map')!;
    };
    // Busca en la pantalla un punto que caiga en una montaña.
    let spot: [number, number] | null = null;
    const probe = new SurfaceView();
    probe.enter(p);
    probe.tool = 'volcano';
    const probeCalls: number[] = [];
    const probeMap = draw(probe, probeCalls, []);
    for (let sy = 40; sy < 240 && !spot; sy += 3) {
      for (let sx = 4; sx < 380 && !spot; sx += 3) {
        probeMap.onHold!(sx, sy, SUPERVOLCANO_HOLD_SECONDS);
        if (probeCalls.length > 0) spot = [sx, sy];
      }
    }
    expect(spot).not.toBeNull();
    const [sx, sy] = spot!;

    const view = new SurfaceView();
    view.enter(p);
    view.tool = 'volcano';
    const calls: number[] = [];
    const painted: number[] = [];
    const map = draw(view, calls, painted);
    map.onHold!(sx, sy, SUPERVOLCANO_HOLD_SECONDS / 2);
    expect(calls).toHaveLength(0);
    map.onHold!(sx, sy, SUPERVOLCANO_HOLD_SECONDS);
    map.onHold!(sx, sy, SUPERVOLCANO_HOLD_SECONDS + 1);
    expect(calls).toHaveLength(1);
    map.onTap(sx, sy);
    expect(painted).toHaveLength(0);
    // Una pulsación corta pinta un volcán, como siempre.
    map.onTap(sx, sy);
    expect(painted).toHaveLength(1);
  });

  it('con otro pincel, mantener pulsado no hace estallar nada', () => {
    const { world, p } = setup();
    const view = new SurfaceView();
    view.enter(p);
    view.tool = 'forest';
    const calls: number[] = [];
    const ui = new UiFrame();
    view.draw(fakeCtx(), ui, world, rules, 0, 0, {
      close: () => {},
      paint: () => {},
      supervolcano: (_p, tile) => calls.push(tile),
    });
    const map = ui.draggables.find((d) => d.id === 'surface:map')!;
    for (let sx = 4; sx < 380; sx += 6) map.onHold!(sx, 120, SUPERVOLCANO_HOLD_SECONDS + 1);
    expect(calls).toHaveLength(0);
  });
});

describe('quitar el cinturón', () => {
  it('al agujero: desaparece y ya no caen asteroides', () => {
    const { world, star, p } = setup();
    const b = belt(world, star);
    expect(throwBeltIntoBlackHole(world, b)).toBe(false);
    const bh = blackHole(world);
    expect(throwBeltIntoBlackHole(world, b)).toBe(true);
    expect(world.belts).toHaveLength(0);
    expect(drainEvents(world).find((e) => e.type === 'belt_swallowed')).toMatchObject({
      id: b.id,
      holeId: bh.id,
    });
    beltImpact.update({ world, rules, p, host: star, years: 1e13 });
    expect(drainEvents(world).map((e) => e.type)).not.toContain('belt_impact');
  });

  it('con Atraer: se junta en el planeta, que se queda con sus elementos y su hierro', () => {
    const { world, star, p } = setup();
    p.elements = p.elements.filter((z) => z !== 28);
    const iron = p.bars.iron;
    const b = belt(world, star, [28]);
    expect(gatherBelt(world, rules, b, p)).toBe(true);
    expect(world.belts).toHaveLength(0);
    expect(p.elements).toContain(28);
    expect(p.bars.iron).toBeGreaterThan(iron);
    expect(drainEvents(world).find((e) => e.type === 'belt_gathered')).toMatchObject({
      id: p.id,
      beltId: b.id,
      elements: [28],
    });
    expect(historyText(p.history.at(-1)!)).toBe(
      'se le junta el cinturón de asteroides (elementos nuevos: 1)',
    );
  });

  it('con Atraer no se junta en un planeta de otro sistema', () => {
    const { world, star, p } = setup();
    const b = belt(world, star);
    expect(gatherBelt(world, rules, { ...b, hostId: -5 }, p)).toBe(false);
    expect(world.belts).toHaveLength(1);
  });

  it('los poderes: Atraer toca el cinturón y luego el planeta; sin cinturón, la ficha', () => {
    const { world, star, p } = setup();
    const notes: string[] = [];
    const e = env(world, notes);
    expect(attract.tapPlanet!(e, p)).toBe(false);
    const b = belt(world, star);
    attract.tapBelt!(e, b);
    expect(notes.at(-1)).toBe('Ahora toca el planeta donde se junta');
    expect(attract.tapPlanet!(e, p)).toBe(true);
    expect(world.belts).toHaveLength(0);

    const b2 = belt(world, star);
    swallow.tapBelt!(e, b2);
    expect(notes.at(-1)).toBe('No hay ningún agujero negro');
    blackHole(world);
    swallow.tapBelt!(e, b2);
    expect(world.belts).toHaveLength(0);
  });

  it('se ve: los puntos salen hacia el agujero o caen en el planeta, y se acaba', () => {
    // Al agujero, el anillo se estira hacia donde está.
    const [x] = goneDot(0, 10, 0.9, 100, 100, 20, 'swallowed', 0, null);
    expect(x).toBeGreaterThan(120);
    // Con Atraer, al final todos están en el planeta.
    const end = goneDot(3, 10, 1, 100, 100, 20, 'gathered', 0, [140, 90]);
    expect(end[0]).toBeCloseTo(140);
    expect(end[1]).toBeCloseTo(90);

    const fx = new BeltFx();
    fx.onEvent(
      { type: 'belt_gathered', year: 0, id: 7, hostId: 3, distance: 1, metal: true, x: 0, y: 0 },
      0,
    );
    expect(fx.active(3, 0.5)).toBe(true);
    const fills: string[] = [];
    const ctx = {
      fillStyle: '',
      globalAlpha: 1,
      fillRect() {
        fills.push(String(this.fillStyle));
      },
    } as PixelCtx;
    const frame = { cx: 100, cy: 100, rMin: 10, rMax: 100 } as never;
    fx.draw(ctx, 3, frame, rules, 0.5, () => [140, 90]);
    expect(fills).toContain('#a8acb8');
    expect(fx.active(3, BELT_FX_SECONDS + 0.1)).toBe(false);
  });
});

describe('Calentar y Enfriar', () => {
  it('cada toque mueve la temperatura un escalón y el clima un grado, al instante', () => {
    const { world, star, p } = setup();
    const t0 = planetClimate(p, star, rules).tempK;
    heat.tapPlanet!(env(world), p);
    expect(p.heat).toBe(1);
    expect(planetClimate(p, star, rules).tempK).toBeCloseTo(t0 + rules.planets.heatStepK);
    expect(thresholdClimateC(p)).toBe(1);
    // El umbral de +1 se cruza con el toque, sin esperar a la siguiente comprobación.
    expect(p.climateLevel).toBe(1);
    expect(p.history.some((h) => h.kind === 'climate' && h.value === 1)).toBe(true);
    cool.tapPlanet!(env(world), p);
    expect(p.heat).toBe(0);
    expect(p.climateLevel).toBe(0);
    expect(planetClimate(p, star, rules).tempK).toBeCloseTo(t0);
  });

  it('el grado del dios no se pasa con el tiempo (la tendencia sí vuelve a 0)', () => {
    const { world, p } = setup();
    heat.tapPlanet!(env(world), p);
    heat.tapPlanet!(env(world), p);
    for (let i = 0; i < 50; i++) evaluateClimate(world, rules, p, 100e6);
    expect(p.climateLevel).toBe(2);
  });

  it('una partida de antes con escalones carga con la misma temperatura y ya cuenta como clima', () => {
    const { world, star, p } = setup();
    p.heat = 2;
    delete p.climateLevel;
    const before = planetClimate(p, star, rules).tempK;
    evaluateClimate(world, rules, p, 0);
    expect(planetClimate(p, star, rules).tempK).toBeCloseTo(before);
    expect(p.climateLevel).toBe(2);
  });
});
