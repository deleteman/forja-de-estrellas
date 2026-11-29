// Lunas en la vista de sistema (fase 10; src/render/moonView.ts, SystemView y la fila Lunas de la
// ficha): giran alrededor de su planeta, con el zoom se separan y crecen, desde MOON_TAP_ZOOM se
// tocan (ficha y superficie), y tocarlas en la ficha acerca la vista y sigue a su planeta.
import { describe, expect, it } from 'vitest';
import { rules } from '../src/rules/config';
import { CARBON, COMPOSITION_LENGTH, IRON } from '../src/rules/groups';
import {
  MOON_FOCUS_ZOOM,
  MOON_TAP_ZOOM,
  moonColor,
  moonPx,
  moonRingPx,
  moonsTappable,
  placeMoons,
} from '../src/render/moonView';
import { SystemView, type SystemActions } from '../src/render/screens/systemView';
import { planetPosition, planetPx } from '../src/render/systemGeometry';
import { SYSTEM_MAX_ZOOM } from '../src/render/systemZoom';
import { drawPlanetSheet } from '../src/render/ui/planetSheet';
import { UiFrame } from '../src/render/ui/widgets';
import { moonsOf } from '../src/sim/moons';
import { formPlanets, type Planet } from '../src/sim/planets';
import { addStar, createWorld, type World } from '../src/sim/world';
import type { Body } from '../src/sim/bodies';
import { RecordingPainter } from './helpers/recordingPainter';
import { drawBolides } from '../src/render/bolideLayer';
import { MOON_DETAILS, MOON_DETAIL_PX } from '../src/render/moonLook';
import { bodyOnScreen } from '../src/render/moonView';
import { MOONS } from '../src/rules/moons';
import { launchBolide } from '../src/sim/bolides';
import { SystemZoom } from '../src/render/systemZoom';

function fakeCtx(): CanvasRenderingContext2D {
  const state: Record<string | symbol, unknown> = { fillStyle: '', imageSmoothingEnabled: true };
  return new Proxy(state, {
    get: (t, k) => (k in t ? t[k] : () => undefined),
    set: (t, k, v) => ((t[k] = v), true),
  }) as unknown as CanvasRenderingContext2D;
}

function enriched(): number[] {
  const c = new Array<number>(COMPOSITION_LENGTH).fill(0);
  c[0] = 70.5;
  c[1] = 23.5;
  c[3] = 1.5;
  c[CARBON] = 0.3;
  c[4] = 4.2;
  c[IRON] = 1.2;
  c[5] = 0.3;
  return c;
}

/** Un sistema con un gigante de al menos tres lunas. */
function giantSystem(): { world: World; star: Body; giant: Planet } {
  for (let seed = 1; seed < 200; seed++) {
    const world = createWorld(rules, seed);
    const star = addStar(world, { mass: 1, x: 40, y: 30, composition: enriched() }, rules);
    const giant = formPlanets(world, rules, star, 8).find(
      (p) => p.cls === 'giant' && moonsOf(world, p.id).length >= 3,
    );
    if (giant) return { world, star, giant };
  }
  throw new Error('sin gigante con tres lunas');
}

function actions(log: string[]): SystemActions {
  return {
    tapPlanet: (p) => log.push(`tap:${p.id}`),
    openSurface: (p) => log.push(`surface:${p.id}`),
    tapStar: () => undefined,
    openStar: () => undefined,
    dropPlanet: () => undefined,
    canDrag: () => false,
    close: () => undefined,
  };
}

describe('dónde se ven', () => {
  it('cada órbita de luna va más lejos que la anterior y fuera del disco del planeta', () => {
    for (const zoom of [1, MOON_TAP_ZOOM, SYSTEM_MAX_ZOOM]) {
      const r = 4;
      expect(moonRingPx(0, r, zoom) - moonPx(zoom) / 2).toBeGreaterThan(r);
      for (let i = 1; i < 6; i++) {
        expect(moonRingPx(i, r, zoom) - moonRingPx(i - 1, r, zoom)).toBeGreaterThanOrEqual(
          moonPx(zoom) + 1,
        );
        const big = moonPx(zoom, true);
        expect(
          moonRingPx(i, r, zoom, big) - moonRingPx(i - 1, r, zoom, big),
        ).toBeGreaterThanOrEqual(big + 1);
      }
    }
  });

  it('con el zoom se separan y crecen', () => {
    expect(moonRingPx(3, 4, SYSTEM_MAX_ZOOM) - moonRingPx(0, 4, SYSTEM_MAX_ZOOM)).toBeGreaterThan(
      2 * (moonRingPx(3, 4, 1) - moonRingPx(0, 4, 1)),
    );
    expect(moonPx(1)).toBe(1);
    expect(moonPx(SYSTEM_MAX_ZOOM)).toBeGreaterThan(1);
  });

  it('a ×4 una luna mide al menos 5 px; la grande, más; y nunca menguan al acercarse', () => {
    expect(moonPx(4)).toBeGreaterThanOrEqual(5);
    expect(moonPx(4, true)).toBeGreaterThan(moonPx(4));
    for (let z = 1; z < SYSTEM_MAX_ZOOM; z += 0.25) {
      expect(moonPx(z + 0.25)).toBeGreaterThanOrEqual(moonPx(z));
    }
  });

  it('se tocan desde MOON_TAP_ZOOM, no antes', () => {
    expect(moonsTappable(MOON_TAP_ZOOM - 0.01)).toBe(false);
    expect(moonsTappable(MOON_TAP_ZOOM)).toBe(true);
  });

  it('giran: las de dentro más deprisa', () => {
    const { world, giant } = giantSystem();
    const moons = moonsOf(world, giant.id);
    const angles = (t: number) => placeMoons(moons, 0, 0, 4, 1, t).map((m) => Math.atan2(m.y, m.x));
    const a0 = angles(0);
    const a1 = angles(0.2);
    const turned = a0.map((a, i) =>
      Math.abs(Math.atan2(Math.sin(a1[i]! - a), Math.cos(a1[i]! - a))),
    );
    expect(turned[0]).toBeGreaterThan(turned[2]!);
  });
});

describe('en la vista de sistema', () => {
  it('se pintan con el color de su tipo, en los dos renders (por el Painter)', () => {
    const { world, star, giant } = giantSystem();
    const view = new SystemView();
    view.enter(star);
    const scene = view.prepare(world, rules, false, 0, 0)!;
    const p = new RecordingPainter();
    view.paint(p, scene, world, rules, 0, 0);
    const [sx, sy] = planetPosition(giant, 0, scene.f, rules);
    const placed = placeMoons(moonsOf(world, giant.id), sx, sy, planetPx(giant, scene.f), 1, 0);
    for (const m of placed) {
      expect(
        p.rects.some(
          (r) =>
            r.color === moonColor(m.moon.type) &&
            Math.abs(r.x - Math.round(m.x)) <= 1 &&
            Math.abs(r.y - Math.round(m.y)) <= 1,
        ),
        `luna ${m.moon.id}`,
      ).toBe(true);
    }
  });

  it('sin zoom no se tocan; a la escala de MOON_TAP_ZOOM, cada una se toca y abre su ficha', () => {
    const { world, star, giant } = giantSystem();
    const view = new SystemView();
    view.enter(star);
    const log: string[] = [];
    const ui = new UiFrame();
    let scene = view.prepare(world, rules, false, 0, 0)!;
    view.drawUi(fakeCtx(), ui, scene, world, rules, 0, 0, actions(log));
    expect(ui.draggables.some((d) => String(d.id).startsWith('moon:'))).toBe(false);

    view.zoom.focus(giant.id, MOON_TAP_ZOOM);
    scene = view.prepare(world, rules, false, 0, 0)!;
    ui.reset();
    view.drawUi(fakeCtx(), ui, scene, world, rules, 0, 0, actions(log));
    const moons = moonsOf(world, giant.id);
    for (const m of moons) expect(ui.draggables.map((d) => d.id)).toContain(`moon:${m.id}`);
    // Tocar en el centro de una luna la elige a ella, no a su planeta.
    const [sx, sy] = planetPosition(giant, 0, scene.f, rules);
    const placed = placeMoons(moons, sx, sy, planetPx(giant, scene.f), MOON_TAP_ZOOM, 0);
    const last = placed[placed.length - 1]!;
    const hit = ui.draggableAt(last.x, last.y)!;
    expect(hit.id).toBe(`moon:${last.moon.id}`);
    hit.onTap!();
    expect(log).toEqual([`tap:${last.moon.id}`]);
    // Doble toque: su superficie.
    hit.onTap!();
    expect(log).toEqual([`tap:${last.moon.id}`, `surface:${last.moon.id}`]);
  });

  it('tocar una luna en la ficha acerca la vista y sigue a su planeta mientras gira', () => {
    const { world, star, giant } = giantSystem();
    const view = new SystemView();
    view.enter(star);
    const moon = moonsOf(world, giant.id)[0]!;
    view.prepare(world, rules, false, 0, 0);
    view.focusMoon(moon);
    expect(view.zoom.zoom).toBe(MOON_FOCUS_ZOOM);
    expect(view.selectedPlanet).toBe(moon.id);
    const base = view.frame(star, rules, false, []);
    for (const t of [0, 0.7, 2.1]) {
      const scene = view.prepare(world, rules, false, 0, t)!;
      const [sx, sy] = planetPosition(giant, t, scene.f, rules);
      // En el centro, salvo que el borde del sistema no deje moverse tanto.
      const max = base.rMax * (MOON_FOCUS_ZOOM - 1);
      if (Math.abs(view.zoom.panX) < max && Math.abs(view.zoom.panY) < max) {
        expect(sx).toBeCloseTo(base.cx, 6);
        expect(sy).toBeCloseTo(base.cy, 6);
      }
    }
    // Arrastrar la vista deja de seguirlo.
    view.zoom.panBy(5, 0);
    expect(view.zoom.follow).toBeNull();
  });
});

describe('fila Lunas de la ficha', () => {
  const sheetActions = (onMoon?: (m: Planet) => void) => ({
    onClose: () => undefined,
    onName: () => undefined,
    onNameCiv: () => undefined,
    onMoon,
  });

  it('un icono por luna que se toca para acercarse a ella', () => {
    const { world, star, giant } = giantSystem();
    const ui = new UiFrame();
    const picked: number[] = [];
    drawPlanetSheet(
      fakeCtx(),
      ui,
      giant,
      star,
      rules,
      null,
      null,
      0,
      sheetActions((m) => picked.push(m.id)),
      world,
    );
    const moons = moonsOf(world, giant.id);
    const buttons = ui.buttons.filter((b) => b.id.startsWith('sheet:moon:'));
    expect(buttons).toHaveLength(moons.length);
    buttons[1]!.onPress();
    expect(picked).toEqual([moons[1]!.id]);
  });

  it('la ficha de una luna dice alrededor de qué planeta gira y no lista lunas', () => {
    const { world, star, giant } = giantSystem();
    const ui = new UiFrame();
    const moon = moonsOf(world, giant.id)[0]!;
    drawPlanetSheet(
      fakeCtx(),
      ui,
      moon,
      star,
      rules,
      null,
      null,
      0,
      sheetActions(() => undefined),
      world,
    );
    expect(ui.buttons.some((b) => b.id.startsWith('sheet:moon:'))).toBe(false);
  });
});

describe('de cerca (zoom hasta ×10)', () => {
  it('el zoom llega a ×10 y a ese aumento una luna se dibuja con detalle', () => {
    expect(SYSTEM_MAX_ZOOM).toBe(10);
    const z = new SystemZoom();
    z.apply({ cx: 100, cy: 100, rMin: 12, rMax: 82, scale: 1 });
    z.zoomAt(100, 100, 50);
    expect(z.zoom).toBe(10);
    expect(moonPx(SYSTEM_MAX_ZOOM)).toBeGreaterThanOrEqual(MOON_DETAIL_PX * 2);
  });

  it('cada tipo de luna tiene su detalle', () => {
    for (const type of Object.keys(MOONS.types)) expect(MOON_DETAILS[type], type).toBeDefined();
  });

  it('de cerca, la luna lleva detalles de su tipo y cara de noche (no un cuadrado liso)', () => {
    const { world, star, giant } = giantSystem();
    const view = new SystemView();
    view.enter(star);
    view.prepare(world, rules, false, 0, 0);
    view.zoom.focus(giant.id, SYSTEM_MAX_ZOOM);
    const scene = view.prepare(world, rules, false, 0, 0)!;
    const p = new RecordingPainter();
    view.paint(p, scene, world, rules, 0, 0);
    const moon = moonsOf(world, giant.id)[0]!;
    const on = bodyOnScreen(world, moon, 0, scene.f, rules)!;
    const near = p.rects.filter(
      (r) => Math.abs(r.x - on.x) <= on.r + 1 && Math.abs(r.y - on.y) <= on.r + 1,
    );
    const colors = new Set(near.map((r) => r.color));
    expect(colors).toContain(moonColor(moon.type));
    expect(colors.size).toBeGreaterThan(2);
  });
});

describe('lo que se lanza a una luna llega a la luna', () => {
  it('el cometa lanzado a una luna acaba en la luna, no en su planeta', () => {
    const { world, star, giant } = giantSystem();
    const view = new SystemView();
    view.enter(star);
    view.prepare(world, rules, false, 0, 0);
    view.zoom.focus(giant.id, SYSTEM_MAX_ZOOM);
    const scene = view.prepare(world, rules, false, 0, 0)!;
    const moon = moonsOf(world, giant.id).at(-1)!;
    const b = launchBolide(world, moon, 'comet')!;
    b.seconds = rules.planets.bolides.travelSeconds * 0.999;
    const rects: Array<[number, number]> = [];
    const ctx = {
      fillStyle: '',
      globalAlpha: 1,
      fillRect: (x: number, y: number) => rects.push([x, y]),
    };
    drawBolides(ctx, world, star.id, 0, 0, scene.f, rules);
    const at = bodyOnScreen(world, moon, 0, scene.f, rules)!;
    const [px, py] = planetPosition(giant, 0, scene.f, rules);
    const dist = (x: number, y: number, [a, c]: [number, number]) => Math.hypot(a - x, c - y);
    const nearest = (x: number, y: number) => Math.min(...rects.map((r) => dist(x, y, r)));
    expect(nearest(at.x, at.y)).toBeLessThan(3);
    // La luna está lejos de su planeta a este aumento: el cometa no acaba en el planeta.
    expect(Math.hypot(at.x - px, at.y - py)).toBeGreaterThan(planetPx(giant, scene.f) + 4);
  });

  it('bodyOnScreen de un planeta es su sitio de siempre', () => {
    const { world, star, giant } = giantSystem();
    const view = new SystemView();
    view.enter(star);
    const scene = view.prepare(world, rules, false, 0, 0)!;
    const on = bodyOnScreen(world, giant, 0.4, scene.f, rules)!;
    expect([on.x, on.y]).toEqual(planetPosition(giant, 0.4, scene.f, rules));
  });
});

describe('sombra de las lunas sobre su planeta', () => {
  /** Rectángulos de sombra entera (umbra) en la mitad de día del planeta. */
  function umbraOnDaySide(towardStar: boolean): number {
    const { world, star, giant } = giantSystem();
    const view = new SystemView();
    view.enter(star);
    view.prepare(world, rules, false, 0, 0);
    view.zoom.focus(giant.id, SYSTEM_MAX_ZOOM);
    const scene = view.prepare(world, rules, false, 0, 0)!;
    const [sx, sy] = planetPosition(giant, 0, scene.f, rules);
    const toStar = Math.atan2(scene.f.cy - sy, scene.f.cx - sx);
    const moons = moonsOf(world, giant.id);
    // Todas lejos de la recta de la estrella salvo la primera, que va justo delante o detrás.
    moons.forEach(
      (m, i) =>
        (m.angle = i === 0 ? (towardStar ? toStar : toStar + Math.PI) : toStar + Math.PI / 2),
    );
    const p = new RecordingPainter();
    view.paint(p, scene, world, rules, 0, 0);
    const r = planetPx(giant, scene.f);
    const [lx, ly] = [Math.cos(toStar), Math.sin(toStar)];
    return p.rects.filter((q) => {
      const dx = q.x + q.w / 2 - sx;
      const dy = q.y - sy;
      return (
        q.color === '#04050c' &&
        q.alpha > 0.6 &&
        Math.hypot(dx, dy) < r &&
        // En la mitad que mira a la estrella (fuera del terminador).
        (dx * lx + dy * ly) / r > 0.3
      );
    }).length;
  }

  it('una luna entre la estrella y su planeta le pinta una sombra en la cara de día', () => {
    expect(umbraOnDaySide(true)).toBeGreaterThan(0);
    expect(umbraOnDaySide(false)).toBe(0);
  });
});
