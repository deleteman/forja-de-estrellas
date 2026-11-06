// Vista de sistema con el Painter (sesión 3): la escala logarítmica de ida y vuelta, la posición de
// los planetas en su órbita, lo que pinta la escena y las piezas que necesita Pixi (anillos
// rellenos y colores rgba).
import { describe, expect, it } from 'vitest';
import { rules } from '../src/rules/config';
import { COMPOSITION_LENGTH } from '../src/rules/groups';
import { annulusSpans, parseCssColor } from '../src/render/painter';
import { SystemView } from '../src/render/screens/systemView';
import {
  distanceForRadius,
  planetPosition,
  radiusForDistance,
  type SystemFrame,
} from '../src/render/systemGeometry';
import { UiFrame } from '../src/render/ui/widgets';
import { formPlanets, type Planet } from '../src/sim/planets';
import { addStar, createWorld } from '../src/sim/world';
import { RecordingPainter } from './helpers/recordingPainter';

const frame: SystemFrame = { cx: 186, cy: 134, rMin: 12, rMax: 82, scale: 1 };

function systemWorld() {
  const world = createWorld(rules, 5);
  const c = new Array<number>(COMPOSITION_LENGTH).fill(0);
  c[0] = 60;
  c[2] = 10;
  const star = addStar(world, { mass: 1, x: 40, y: 30, composition: c }, rules);
  formPlanets(world, rules, star, 4);
  return { world, star };
}

describe('escala logarítmica', () => {
  it('de radio a distancia y vuelta da el mismo radio', () => {
    for (let r = frame.rMin + 1; r < frame.rMax; r += 7) {
      const d = distanceForRadius(r, frame, rules);
      expect(radiusForDistance(d, frame, rules)).toBeCloseTo(r, 6);
    }
  });

  it('de distancia a radio y vuelta da la misma distancia', () => {
    for (const d of [0.4, 1, 3, 10]) {
      const r = radiusForDistance(d, frame, rules);
      if (r <= frame.rMin || r >= frame.rMax) continue;
      expect(distanceForRadius(r, frame, rules)).toBeCloseTo(d, 6);
    }
  });

  it('más lejos es siempre más radio, y fuera del borde es fuera del sistema', () => {
    expect(radiusForDistance(2, frame, rules)).toBeGreaterThan(radiusForDistance(1, frame, rules));
    expect(distanceForRadius(frame.rMax + 50, frame, rules)).toBe(Infinity);
  });
});

describe('planeta en su órbita', () => {
  it('cuatro ángulos caen en los cuatro puntos cardinales de su órbita', () => {
    const r = radiusForDistance(1, frame, rules);
    const at = (angle: number) =>
      planetPosition({ distance: 1, angle } as Planet, 0, frame, rules).map((v) => Math.round(v));
    expect(at(0)).toEqual([Math.round(frame.cx + r), frame.cy]);
    expect(at(Math.PI / 2)).toEqual([frame.cx, Math.round(frame.cy + r)]);
    expect(at(Math.PI)).toEqual([Math.round(frame.cx - r), frame.cy]);
    expect(at((3 * Math.PI) / 2)).toEqual([frame.cx, Math.round(frame.cy - r)]);
  });

  it('con el reloj de las órbitas avanza, y los de dentro van más deprisa', () => {
    const angleAt = (distance: number) => {
      const [x, y] = planetPosition({ distance, angle: 0 } as Planet, 0.3, frame, rules);
      return Math.atan2(y - frame.cy, x - frame.cx);
    };
    expect(Math.abs(angleAt(0.5))).toBeGreaterThan(Math.abs(angleAt(5)));
  });
});

describe('SystemView.paint', () => {
  it('pinta fondo, zona templada, una órbita por planeta, la estrella y los planetas', () => {
    const { world, star } = systemWorld();
    const view = new SystemView();
    view.enter(star);
    const scene = view.prepare(world, rules, false, 1)!;
    expect(scene.planets.length).toBeGreaterThan(0);
    const p = new RecordingPainter();
    view.paint(p, scene, world, rules, 1, 0);
    // Lo primero, el fondo entero.
    expect(p.rects[0]).toMatchObject({ x: 0, y: 0 });
    // La zona templada es un anillo relleno verde.
    expect(p.annuli.some((a) => a.color === '#3aff6a')).toBe(true);
    // La estrella del centro, en el centro.
    expect(p.stars.some((s) => Math.round(s.cx) === scene.f.cx)).toBe(true);
    // Cada planeta pinta su disco del color de su tipo (con las capas de puntos).
    for (const planet of scene.planets) {
      const [sx, sy] = planetPosition(planet, 0, scene.f, rules);
      expect(
        p.rects.some((r) => Math.abs(r.y - Math.round(sy)) <= 4 && Math.abs(r.x - sx) <= 6),
        `planeta ${planet.id}`,
      ).toBe(true);
    }
  });

  it('pintar no registra toques, y drawUi registra la estrella y cada planeta', () => {
    const { world, star } = systemWorld();
    const view = new SystemView();
    view.enter(star);
    const scene = view.prepare(world, rules, false, 1)!;
    const ui = new UiFrame();
    view.paint(new RecordingPainter(), scene, world, rules, 1, 0);
    expect(ui.draggables).toHaveLength(0);
    const ctx = new Proxy(
      {},
      { get: () => () => undefined, set: () => true },
    ) as unknown as CanvasRenderingContext2D;
    view.drawUi(ctx, ui, scene, world, rules, 1, 0, {
      tapPlanet: () => undefined,
      tapStar: () => undefined,
      openStar: () => undefined,
      dropPlanet: () => undefined,
      canDrag: () => false,
      close: () => undefined,
    });
    const ids = ui.draggables.map((d) => d.id);
    expect(ids).toContain('system:star');
    for (const planet of scene.planets) expect(ids).toContain(`planet:${planet.id}`);
    expect(ui.buttons.map((b) => b.id)).toContain('system:back');
  });

  it('si la estrella ya no existe, prepare da null', () => {
    const { world, star } = systemWorld();
    const view = new SystemView();
    view.enter(star);
    world.bodies = world.bodies.filter((b) => b.id !== star.id);
    expect(view.prepare(world, rules, false, 1)).toBeNull();
  });
});

describe('anillo relleno (Pixi)', () => {
  it('cubre el anillo y deja libre el agujero', () => {
    const spans = annulusSpans(50, 50, 5, 10);
    const filled = new Set<string>();
    for (const [x, y, w] of spans) for (let i = 0; i < w; i++) filled.add(`${x + i},${y}`);
    expect(filled.has('50,50')).toBe(false); // el centro
    expect(filled.has('53,50')).toBe(false); // dentro del agujero
    expect(filled.has('58,50')).toBe(true); // en el anillo
    expect(filled.has('50,42')).toBe(true);
    expect(filled.has('62,50')).toBe(false); // fuera
  });

  it('sin agujero es un disco: una franja por fila', () => {
    const spans = annulusSpans(0, 0, 0, 3);
    expect(spans).toHaveLength(7);
    expect(spans[3]).toEqual([-3, 0, 7]);
  });
});

describe('colores CSS para Pixi', () => {
  it('entiende hex y rgba', () => {
    expect(parseCssColor('#FF8A3A')).toEqual({ hex: '#ff8a3a', alpha: 1 });
    expect(parseCssColor('#fff')).toEqual({ hex: '#ffffff', alpha: 1 });
    expect(parseCssColor('rgba(40, 14, 4, 0.85)')).toEqual({ hex: '#280e04', alpha: 0.85 });
    expect(parseCssColor('rgb(255,0,10)')).toEqual({ hex: '#ff000a', alpha: 1 });
    expect(parseCssColor('violeta')).toBeNull();
  });
});
