// Vista de sistema, poderes de sistema y piezas de interfaz nuevas de la fase 3.
import { describe, expect, it } from 'vitest';
import { rules } from '../src/rules/config';
import { formatAU, formatTemp } from '../src/render/format';
import { glyphKey } from '../src/render/font';
import {
  EJECT_MARGIN_PX,
  distanceForRadius,
  planetAngle,
  radiusForDistance,
  type SystemFrame,
} from '../src/render/systemGeometry';
import { historyText } from '../src/render/ui/planetSheet';
import { milestoneText } from '../src/render/ui/hud';
import { lifeInfo } from '../src/sim/bodies';
import { ICONS } from '../src/render/ui/icons';
import { UiFrame } from '../src/render/ui/widgets';
import { CATEGORIES, POWERS } from '../src/input/powers/registry';
import { applyGravity, moveBodies } from '../src/sim/gravity';
import { setCircularOrbit } from '../src/sim/godPowers';
import { formPlanets, type Planet } from '../src/sim/planets';
import { addStar, createWorld, drainEvents } from '../src/sim/world';

const frame: SystemFrame = { cx: 186, cy: 134, rMin: 12, rMax: 82, scale: 1 };

describe('escala de la vista de sistema', () => {
  it('las órbitas posibles caben entre rMin y rMax, de dentro afuera', () => {
    const inner = radiusForDistance(rules.planets.innerAU, frame, rules);
    const outer = radiusForDistance(rules.planets.outerAU, frame, rules);
    expect(inner).toBeGreaterThan(frame.rMin);
    expect(outer).toBeLessThan(frame.rMax);
    expect(radiusForDistance(1, frame, rules)).toBeGreaterThan(inner);
    expect(radiusForDistance(1, frame, rules)).toBeLessThan(outer);
  });

  it('radio y distancia son inversas, y la escala sigue a √L', () => {
    for (const d of [0.3, 1, 5.2, 30]) {
      const r = radiusForDistance(d, frame, rules);
      expect(distanceForRadius(r, frame, rules)).toBeCloseTo(d, 6);
    }
    const big = { ...frame, scale: 56 };
    expect(radiusForDistance(56, big, rules)).toBeCloseTo(radiusForDistance(1, frame, rules), 6);
  });

  it('soltar más allá del borde expulsa el planeta', () => {
    expect(distanceForRadius(frame.rMax + EJECT_MARGIN_PX + 1, frame, rules)).toBe(Infinity);
    expect(distanceForRadius(frame.rMax + EJECT_MARGIN_PX - 1, frame, rules)).toBeLessThan(
      Infinity,
    );
  });

  it('los planetas de dentro giran más deprisa', () => {
    const p = (distance: number) => ({ distance, angle: 0 }) as Planet;
    expect(planetAngle(p(0.3), 1, frame, rules)).toBeGreaterThan(
      planetAngle(p(5), 1, frame, rules),
    );
    expect(planetAngle(p(1), 0, frame, rules)).toBe(0);
  });
});

describe('Poner en órbita', () => {
  it('da una velocidad perpendicular que mantiene la distancia', () => {
    const world = createWorld(rules);
    const sun = addStar(world, { mass: 20, x: 48, y: 32 }, rules);
    const moon = addStar(world, { mass: 0.1, x: 54, y: 32 }, rules);
    expect(setCircularOrbit(world, rules, moon, sun)).toBe(true);
    expect(moon.vx).toBeCloseTo(0, 9);
    expect(Math.abs(moon.vy)).toBeGreaterThan(0);
    expect(drainEvents(world)[0]).toMatchObject({ type: 'orbit_set', id: moon.id, center: sun.id });
    const r0 = Math.hypot(moon.x - sun.x, moon.y - sun.y);
    for (let i = 0; i < 30; i++) {
      applyGravity(world.bodies, rules);
      moveBodies(world.bodies, rules, world.gas.cols, world.gas.rows);
    }
    const r1 = Math.hypot(moon.x - sun.x, moon.y - sun.y);
    expect(Math.abs(r1 - r0) / r0).toBeLessThan(0.1);
  });

  it('no se puede poner un cuerpo en órbita de sí mismo', () => {
    const world = createWorld(rules);
    const a = addStar(world, { mass: 1, x: 10, y: 10 }, rules);
    expect(setCircularOrbit(world, rules, a, a)).toBe(false);
  });
});

describe('interfaz', () => {
  it('el arrastrable más cercano gana cuando se solapan', () => {
    const ui = new UiFrame();
    const tap = () => {};
    ui.draggable({ id: 'a', x: 0, y: 0, w: 16, h: 16, onTap: tap });
    ui.draggable({ id: 'b', x: 6, y: 6, w: 16, h: 16, onTap: tap });
    expect(ui.draggableAt(4, 4)?.id).toBe('a');
    expect(ui.draggableAt(13, 13)?.id).toBe('b');
    expect(ui.draggableAt(40, 40)).toBeUndefined();
    ui.reset();
    expect(ui.draggableAt(4, 4)).toBeUndefined();
  });

  it('distancias en UA y temperaturas en grados', () => {
    expect(formatAU(0.39)).toBe('0,39 UA');
    expect(formatAU(5.2)).toBe('5,2 UA');
    expect(formatAU(56.2)).toBe('56 UA');
    expect(formatAU(1)).toBe('1 UA');
    expect(formatTemp(288)).toBe('15 °C');
    expect(formatTemp(122)).toBe('-151 °C');
    expect(glyphKey('°')).toBe('°');
  });

  it('el historial se cuenta en palabras', () => {
    expect(historyText({ year: 0, kind: 'born', value: 'ocean' })).toBe('nace: oceánico');
    expect(historyText({ year: 0, kind: 'type', value: 'lava', from: 'snowball' })).toBe(
      'deshelado: mundo de lava',
    );
    expect(historyText({ year: 0, kind: 'asteroid', value: 92 })).toBe('asteroide de uranio');
    expect(historyText({ year: 0, kind: 'heat', value: 2 })).toBe('temperatura +2');
  });

  it('cada poder tiene icono y pestaña, y cada pestaña su icono', () => {
    const tabs = new Set(CATEGORIES.map((c) => c.id));
    for (const p of POWERS) {
      expect(ICONS[p.icon], p.id).toBeDefined();
      expect(tabs.has(p.category), p.id).toBe(true);
    }
    for (const c of CATEGORIES) expect(ICONS[c.icon], c.id).toBeDefined();
    for (const name of ['back', 'radiation', 'lens']) expect(ICONS[name]).toBeDefined();
  });

  it('los iconos nuevos son de 8 × 8', () => {
    for (const [name, rows] of Object.entries(ICONS)) {
      expect(rows, name).toHaveLength(8);
      for (const r of rows) expect(r.length, name).toBe(8);
    }
  });

  it('los poderes de planeta actúan sobre planetas y, fuera, entran en el sistema', () => {
    const world = createWorld(rules);
    const star = addStar(world, { mass: 1, x: 40, y: 30 }, rules);
    const opened: number[] = [];
    const notes: string[] = [];
    const env = {
      world,
      rules,
      notify: (t: string) => notes.push(t),
      openSystem: (b: { id: number }) => opened.push(b.id),
      seedZ: () => null,
      openElementPicker: () => {},
      hasReward: () => false,
    } as never;
    for (const id of ['comet', 'asteroid', 'heat', 'cool', 'swallow']) {
      const power = POWERS.find((p) => p.id === id)!;
      expect(power.tapPlanet, id).toBeDefined();
      power.tapBody!(env, star);
    }
    expect(opened).toHaveLength(5);
    const comp = new Array<number>(11).fill(0);
    comp[0] = 70;
    comp[4] = 5;
    const p = formPlanets(world, rules, { ...star, composition: comp }, 1)[0]!;
    POWERS.find((x) => x.id === 'heat')!.tapPlanet!(env, p);
    expect(p.heat).toBe(1);
    POWERS.find((x) => x.id === 'name')!.tapPlanet!(env, p);
    expect(notes.at(-1)).toMatch(/estrella/);
  });
});

describe('vida de la estrella en la ficha', () => {
  const star = (mass: number) => {
    const world = createWorld(rules);
    return addStar(world, { mass, x: 10, y: 10 }, rules);
  };

  it('una tipo Sol se hace vieja al 90 % de su vida y muere al final', () => {
    const s = star(1);
    s.age = 1e9;
    const info = lifeInfo(s, rules);
    expect(info.lifeYears).toBeCloseTo(10_000e6, -3);
    expect(info.next).toEqual({ kind: 'old', inYears: 9_000e6 - 1e9 });
    expect(milestoneText(info)).toBe('Se hace vieja en 8.000 millones de años');
    s.phase = 'red_giant';
    s.age = 9_500e6;
    expect(lifeInfo(s, rules).next).toEqual({ kind: 'dies', inYears: 500e6 });
  });

  it('las masivas explotan, las de más de 40 colapsan y las enanas rojas no mueren', () => {
    expect(lifeInfo(star(12), rules).next?.kind).toBe('explodes');
    expect(lifeInfo(star(50), rules).next?.kind).toBe('collapses');
    const red = lifeInfo(star(0.3), rules);
    expect(red.next?.kind).toBe('never');
    expect(milestoneText(red)).toBe('Vive más que el universo');
  });

  it('la enana marrón se apaga y los cadáveres no tienen vida', () => {
    const bd = star(0.05);
    bd.age = 40e6;
    expect(lifeInfo(bd, rules).next).toEqual({ kind: 'fades', inYears: 60e6 });
    const wd = star(1);
    wd.phase = 'white_dwarf';
    expect(lifeInfo(wd, rules)).toEqual({ lifeYears: null, next: null });
    expect(milestoneText(lifeInfo(wd, rules))).toBe('');
  });

  it('la vida coincide con la fórmula 10.000 × M^-2,5 (con el ritmo de las estrellas)', () => {
    expect(lifeInfo(star(2), rules).lifeYears).toBeCloseTo(1767.8e6, -5);
  });
});
