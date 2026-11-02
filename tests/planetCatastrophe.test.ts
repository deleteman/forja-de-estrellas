// Lo que le pasa a la civilización de un planeta queda en su historia, y los cambios bruscos se
// ven: ruinas que arden, destello y aviso en la superficie, y un anillo rojo en la vista de sistema.
import { describe, expect, it } from 'vitest';
import { rules } from '../src/rules/config';
import { COMPOSITION_LENGTH } from '../src/rules/groups';
import { ALARM_SECONDS, PlanetAlarms } from '../src/render/planetAlarms';
import {
  BIG_CHANGE,
  RUIN_SECONDS,
  SurfaceFx,
  changedShare,
  lostCities,
  newEntries,
} from '../src/render/surfaceFx';
import { sceneOf } from '../src/render/surfaceScene';
import { SurfaceView, endingText } from '../src/render/screens/surfaceView';
import { historyText, isCatastrophe } from '../src/render/ui/planetHistory';
import { UiFrame } from '../src/render/ui/widgets';
import type { Body } from '../src/sim/bodies';
import { advanceCiv, createCiv, killCiv, leavePlanet, regressCiv, type Civ } from '../src/sim/civ';
import { endLife, startLife } from '../src/sim/life';
import { destroyPlanet, formPlanets, type Planet, type PlanetHistory } from '../src/sim/planets';
import { addStar, createWorld, drainEvents, type World } from '../src/sim/world';

function civPlanet(seed = 4): { world: World; star: Body; p: Planet; civ: Civ } {
  const world = createWorld(rules, seed);
  const composition = new Array<number>(COMPOSITION_LENGTH).fill(0);
  composition[0] = 70;
  const star = addStar(world, { mass: 1, x: 40, y: 30, composition }, rules);
  const p = formPlanets(world, rules, star, 1)[0]!;
  p.cls = 'rocky';
  p.type = 'ocean';
  p.distance = 1;
  p.heat = 0;
  p.bars = { iron: 0.2, rock: 0.5, water: 0.12, gases: 0.16, carbon: 0.02 };
  startLife(world, p, star);
  const civ = createCiv(world, rules, p, star)!;
  // Una civilización avanzada, con varias ciudades en la superficie.
  civ.stage = 5;
  p.life!.stage = 5;
  civ.stageYears = 1e9;
  drainEvents(world);
  return { world, star, p, civ };
}

const kinds = (p: Planet) => p.history.map((h) => h.kind);

describe('la historia del planeta cuenta lo de su civilización', () => {
  it('nace la civilización, sube y colapsa', () => {
    const { world, p, civ } = civPlanet();
    expect(kinds(p)).toContain('civ');
    expect(historyText(p.history.find((h) => h.kind === 'civ')!)).toBe(
      `nace la civilización ${civ.name}`,
    );
    regressCiv(world, rules, civ, 'collapse');
    const down = p.history.at(-1)!;
    expect(down).toMatchObject({ kind: 'civ_stage', from: 'down', cause: 'collapse' });
    expect(historyText(down)).toMatch(/^colapso: vuelve a /);
    expect(isCatastrophe(down)).toBe(true);
    // De Tribus a la Edad de los metales con hierro a mano.
    civ.stage = 2;
    p.life!.stage = 2;
    p.elements = [26];
    expect(advanceCiv(world, rules, civ, 'blessed')).toBe(true);
    const up = p.history.at(-1)!;
    expect(up).toMatchObject({ kind: 'civ_stage', from: 'up' });
    expect(historyText(up)).toBe('llega a edad de los metales');
    expect(isCatastrophe(up)).toBe(false);
  });

  it('si se autodestruye queda escrito, aunque el planeta conserve su vida compleja', () => {
    const { world, p, civ } = civPlanet();
    killCiv(world, rules, civ, 'self_destruct');
    expect(p.life).not.toBeNull();
    const end = p.history.at(-1)!;
    expect(end).toMatchObject({ kind: 'civ_end', value: civ.name, cause: 'self_destruct' });
    expect(historyText(end)).toBe(`desaparece ${civ.name}: se autodestruye`);
    expect(isCatastrophe(end)).toBe(true);
  });

  it('una conquista y una extinción también, con su causa', () => {
    const { world, star, p, civ } = civPlanet();
    const other = createCiv(world, rules, p, star)!;
    leavePlanet(world, p, civ.id, other);
    expect(historyText(p.history.at(-1)!)).toBe(`${other.name} conquista a ${civ.name}`);
    endLife(world, rules, p, 'flood');
    expect(historyText(p.history.find((h) => h.kind === 'extinct')!)).toBe(
      'se extingue la vida: se ahogó',
    );
  });
});

describe('efectos de la superficie: piezas puras', () => {
  it('ciudades perdidas: las que ya no están o cambiaron de dueño', () => {
    const a = { tile: 1, civId: 1, capital: true };
    const b = { tile: 2, civId: 1, capital: false };
    expect(lostCities([a, b], [a])).toEqual([b]);
    expect(lostCities([a], [{ ...a, civId: 2 }])).toEqual([a]);
    expect(lostCities([a], [a, b])).toEqual([]);
  });

  it('fracción de casillas cambiadas y entradas nuevas de la historia', () => {
    expect(changedShare(['a', 'b', 'c', 'd'], ['a', 'x', 'c', 'y'])).toBe(0.5);
    expect(changedShare(['a'], ['a'])).toBe(0);
    const h: PlanetHistory[] = [
      { year: 1, kind: 'comet' },
      { year: 2, kind: 'moon' },
      { year: 3, kind: 'decay' },
    ];
    expect(newEntries(h, h[0])).toEqual([h[1], h[2]]);
    expect(newEntries(h, h[2])).toEqual([]);
    expect(newEntries(h, { year: 0, kind: 'comet' })).toEqual(h);
  });
});

describe('efectos de la superficie: lo que se ve', () => {
  it('al mirar un planeta no se anuncia lo que ya pasó; lo nuevo sí, con ruinas y sacudida', () => {
    const { world, p, civ } = civPlanet();
    const fx = new SurfaceFx();
    const before = sceneOf(world, rules, p)!;
    expect(before.layer.cities.length).toBeGreaterThan(1);
    expect(fx.observe(p, before, 0)).toBe(false);
    expect(fx.shake(0.1)).toEqual([0, 0]);

    killCiv(world, rules, civ, 'self_destruct');
    const after = sceneOf(world, rules, p)!;
    expect(after.layer.cities).toHaveLength(0);
    const big = fx.observe(p, after, 1);
    expect(big).toBe(changedShare(before.colors, after.colors) >= BIG_CHANGE);
    expect(fx.shake(1.1)).not.toEqual([0, 0]);

    // Se dibujan las ruinas y el aviso, que al tocarlo abre la historia.
    const fills: string[] = [];
    const ctx = fakeCtx(fills);
    fx.drawRuins(ctx, { top: 0, cell: 4, cols: after.map.cols, scroll: 0, mapW: 384 }, 1.2);
    expect(fills).toContain('#ff8a3a');
    const ui = new UiFrame();
    let opened = false;
    fx.drawBanner(ctx, ui, 1.2, 46, () => (opened = true));
    ui.buttons.find((b) => b.id === 'surface:banner')!.onPress();
    expect(opened).toBe(true);
    // Pasado un rato, ni ruinas ni aviso.
    fx.observe(p, after, 1 + RUIN_SECONDS + 1);
    const later: string[] = [];
    fx.drawRuins(
      fakeCtx(later),
      { top: 0, cell: 4, cols: after.map.cols, scroll: 0, mapW: 384 },
      1 + RUIN_SECONDS + 1,
    );
    expect(later).toHaveLength(0);
  });

  it('la vista de superficie tiene el botón Historia, y con la historia abierta el mapa no se toca', () => {
    const { world, p } = civPlanet();
    const view = new SurfaceView();
    view.enter(p);
    let ui = drawView(view, world, 0, () => {});
    expect(ui.draggables.some((d) => d.id === 'surface:map')).toBe(true);
    ui.buttons.find((b) => b.id === 'surface:history')!.onPress();
    expect(view.historyOpen).toBe(true);
    ui = drawView(view, world, 0, () => {});
    expect(ui.draggables.some((d) => d.id === 'surface:map')).toBe(false);
    ui.buttons.find((b) => b.id === 'sheet:close')!.onPress();
    expect(view.historyOpen).toBe(false);
  });

  it('si el planeta se destruye mientras se mira, se ve unos segundos antes de salir', () => {
    const { world, p } = civPlanet();
    const view = new SurfaceView();
    view.enter(p);
    drawView(view, world, 0, () => {});
    destroyPlanet(world, p, 'black_hole');
    expect(endingText(world, p.id)).toBe('El planeta ha sido destruido');
    let closed = false;
    const ui = drawView(view, world, 1, () => (closed = true));
    expect(closed).toBe(false);
    expect(ui.buttons.some((b) => b.id === 'surface:banner')).toBe(true);
    drawView(view, world, 2, () => (closed = true));
    expect(closed).toBe(false);
    drawView(view, world, 5, () => (closed = true));
    expect(closed).toBe(true);
  });
});

describe('anillo rojo en la vista de sistema', () => {
  it('late solo tras una catástrofe nueva, y se apaga', () => {
    const { world, p, civ } = civPlanet();
    const alarms = new PlanetAlarms();
    alarms.observe([p], 0);
    expect(alarms.alarm(p.id, 0)).toBeNull();
    regressCiv(world, rules, civ, 'collapse');
    alarms.observe([p], 1);
    expect(alarms.alarm(p.id, 1.5)).not.toBeNull();
    expect(alarms.alarm(p.id, 1 + ALARM_SECONDS + 0.1)).toBeNull();
    // Algo bueno no hace latir.
    p.history.push({ year: world.year, kind: 'comet' });
    alarms.observe([p], 10);
    expect(alarms.alarm(p.id, 10.5)).toBeNull();
  });
});

function fakeCtx(fills: string[] = []): CanvasRenderingContext2D {
  const state: Record<string | symbol, unknown> = {
    fillStyle: '',
    globalAlpha: 1,
    imageSmoothingEnabled: true,
  };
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

function drawView(view: SurfaceView, world: World, clock: number, close: () => void): UiFrame {
  const ui = new UiFrame();
  view.draw(fakeCtx(), ui, world, rules, clock, clock, { close, paint: () => {} });
  return ui;
}
