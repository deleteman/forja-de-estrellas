// Lo que se ve de las catástrofes que pasan solas (fase 9): erupción y ceniza del supervolcán,
// meteorito del cinturón con su ola, la marea del deshielo brusco y el bombardeo temprano, en la
// superficie y en la vista de sistema.
import { describe, expect, it } from 'vitest';
import { rules } from '../src/rules/config';
import { COMPOSITION_LENGTH } from '../src/rules/groups';
import { tileLevel } from '../src/rules/surface';
import {
  ASH_SECONDS,
  FALL_SECONDS,
  HIT_EVERY,
  HIT_SECONDS,
  TIDE_SECONDS,
  ashAlpha,
  bombardmentHits,
  floodOrder,
  tideDelay,
  tileCenters,
} from '../src/render/naturalFx';
import type { PixelCtx } from '../src/render/painter';
import { BELT_SPARK_SECONDS, PlanetAlarms } from '../src/render/planetAlarms';
import { SurfaceFx } from '../src/render/surfaceFx';
import { sceneOf } from '../src/render/surfaceScene';
import type { Body } from '../src/sim/bodies';
import { evaluateClimate } from '../src/sim/climate';
import { beltStrike } from '../src/sim/natural/beltImpact';
import { eruptAt } from '../src/sim/natural/supervolcano';
import { formPlanets, reclassify, type Belt, type Planet } from '../src/sim/planets';
import { planetSurface } from '../src/sim/surface';
import { addStar, createWorld, drainEvents, type World } from '../src/sim/world';

const ALL = [1, 6, 7, 8, 13, 14, 15, 16, 22, 26, 29, 47, 50, 57, 78, 79, 92];

function setup(seed = 4): { world: World; star: Body; p: Planet } {
  const world = createWorld(rules, seed);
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

function belt(world: World, star: Body): Belt {
  const b: Belt = {
    id: 900,
    hostId: star.id,
    distance: 1,
    angle: 0,
    bars: { iron: 0.5, rock: 0.5, water: 0, gases: 0, carbon: 0 },
    elements: [26],
    bornYear: world.year,
  };
  world.belts.push(b);
  return b;
}

function pixels(fills: string[] = []): PixelCtx {
  return {
    fillStyle: '',
    globalAlpha: 1,
    fillRect() {
      fills.push(String(this.fillStyle));
    },
  } as PixelCtx;
}

const frameFor = (cols: number) => ({ top: 0, cell: 4, cols, scroll: 0, mapW: cols * 4 });

describe('reglas del dibujo', () => {
  it('la marea avanza desde el mar de antes; un lago nuevo suelto llega el último', () => {
    // Una fila: mar, tres casillas que se inundan seguidas, tierra, una suelta y tierra.
    const before = [-1, 1, 1, 1, 1, 1, 1];
    const after = [-1, -1, -1, -1, 1, -1, 1];
    const flood = floodOrder(before, after, 7, 1);
    expect(flood.tiles).toEqual([1, 2, 3, 5]);
    expect(flood.steps).toEqual([1, 2, 3, 4]);
    expect(flood.maxStep).toBe(4);
    expect(tideDelay(1, flood.maxStep)).toBe(0);
    expect(tideDelay(4, flood.maxStep)).toBeCloseTo(TIDE_SECONDS);
    // Sin costa nueva, nada.
    expect(floodOrder(before, before, 7, 1).tiles).toEqual([]);
  });

  it('el bombardeo sale del reloj y la semilla: igual dos veces, dentro del mapa', () => {
    const a = bombardmentHits(7, 12.34, 500);
    expect(a).toEqual(bombardmentHits(7, 12.34, 500));
    expect(a.length).toBe(Math.ceil(HIT_SECONDS / HIT_EVERY));
    for (const h of a) {
      expect(h.tile).toBeGreaterThanOrEqual(0);
      expect(h.tile).toBeLessThan(500);
      expect(h.t).toBeGreaterThanOrEqual(0);
      expect(h.t).toBeLessThan(1);
    }
    expect(bombardmentHits(8, 12.34, 500)).not.toEqual(a);
  });

  it('la ceniza oscurece entera y luego se aclara hasta desaparecer', () => {
    expect(ashAlpha(-0.1)).toBe(0);
    expect(ashAlpha(0)).toBeGreaterThan(0.4);
    expect(ashAlpha(0.3)).toBe(ashAlpha(0));
    expect(ashAlpha(0.9)).toBeLessThan(ashAlpha(0));
    expect(ashAlpha(1)).toBe(0);
  });

  it('una casilla se dibuja en cada vuelta del mapa que se ve', () => {
    const f = { top: 0, cell: 4, cols: 10, scroll: 0, mapW: 40 };
    const xs = tileCenters(f, 3).map(([x]) => x);
    expect(xs[0]).toBe(14);
    expect(xs.every((x, i) => i === 0 || x - xs[i - 1]! === 40)).toBe(true);
  });
});

describe('en la superficie', () => {
  it('el supervolcán: lava y columna en su casilla, y la ceniza oscurece el mapa 3 segundos', () => {
    const { world, star, p } = setup();
    const map = planetSurface(world, rules, p, star);
    const tile = map.rel.findIndex((r) => tileLevel(r, rules.surface) === 'mountain');
    expect(tile).toBeGreaterThanOrEqual(0);
    const fx = new SurfaceFx();
    fx.observe(p, sceneOf(world, rules, p)!, 0);
    eruptAt(world, rules, p, star, tile);
    expect(p.history.at(-1)).toMatchObject({ kind: 'supervolcano', tile });
    const after = sceneOf(world, rules, p)!;
    fx.observe(p, after, 1);
    expect(fx.naturalActive(1.5)).toBe(true);
    const fills: string[] = [];
    // El mapa es más ancho que la pantalla: se lleva la vista a la casilla.
    const view = { ...frameFor(after.map.cols), scroll: (tile % after.map.cols) - 5 };
    fx.drawNatural(pixels(fills), view, 1.5);
    expect(fills).toContain('#2a2420');
    expect(fills).toContain('#5a524a');
    // Pasada la ceniza, ya no queda nada.
    fx.observe(p, after, 1 + ASH_SECONDS + 0.1);
    expect(fx.naturalActive(1 + ASH_SECONDS + 0.1)).toBe(false);
  });

  it('el asteroide del cinturón cae; en el mar levanta una ola de espuma, en tierra no', () => {
    const { world, star, p } = setup();
    const b = belt(world, star);
    const map = planetSurface(world, rules, p, star);
    const sea = map.rel.findIndex((r) => r < 0);
    const fx = new SurfaceFx();
    fx.observe(p, sceneOf(world, rules, p)!, 0);
    beltStrike(world, rules, p, star, b, sea, () => 0.99);
    expect(p.history.at(-1)).toMatchObject({ kind: 'meteor', from: 'belt', tile: sea });
    const after = sceneOf(world, rules, p)!;
    fx.observe(p, after, 1);
    // Mientras cae, la cabeza al rojo; después, la ola.
    const falling: string[] = [];
    fx.drawNatural(pixels(falling), frameFor(after.map.cols), 1 + FALL_SECONDS / 2);
    expect(falling).toContain('#fff1d0');
    const wave: string[] = [];
    fx.drawNatural(pixels(wave), frameFor(after.map.cols), 1 + FALL_SECONDS + 1);
    expect(wave).toContain('#e8f6ff');

    const land = map.rel.findIndex((r) => r > 0);
    const fx2 = new SurfaceFx();
    fx2.observe(p, after, 0);
    beltStrike(world, rules, p, star, b, land, () => 0.99);
    const onLand = sceneOf(world, rules, p)!;
    fx2.observe(p, onLand, 1);
    const dry: string[] = [];
    fx2.drawNatural(pixels(dry), frameFor(onLand.map.cols), 1 + FALL_SECONDS + 1);
    expect(dry).not.toContain('#e8f6ff');
  });

  it('el deshielo brusco: la espuma recorre la costa nueva en un segundo', () => {
    const { world, p } = setup();
    p.climate = -3.5;
    evaluateClimate(world, rules, p, 0);
    drainEvents(world);
    const fx = new SurfaceFx();
    const before = sceneOf(world, rules, p)!;
    fx.observe(p, before, 0);
    p.climate = 2.5;
    evaluateClimate(world, rules, p, 0);
    expect(p.history.some((h) => h.kind === 'flash_melt')).toBe(true);
    const after = sceneOf(world, rules, p)!;
    expect(after.map.seaCount).toBeGreaterThan(before.map.seaCount);
    fx.observe(p, after, 1);
    expect(fx.naturalActive(1.2)).toBe(true);
    const fills: string[] = [];
    fx.drawNatural(pixels(fills), frameFor(after.map.cols), 1.05);
    expect(fills).toContain('#ffffff');
  });

  it('el bombardeo: caen meteoritos mientras dura, y al acabar ya no', () => {
    const { world, p } = setup();
    p.bombardment = 'on';
    const fx = new SurfaceFx();
    const scene = sceneOf(world, rules, p)!;
    fx.observe(p, scene, 0);
    expect(fx.naturalActive(0)).toBe(true);
    const fills: string[] = [];
    fx.drawNatural(pixels(fills), frameFor(scene.map.cols), 5.1);
    expect(fills.length).toBeGreaterThan(0);
    p.bombardment = 'done';
    fx.observe(p, scene, 6);
    expect(fx.naturalActive(6)).toBe(false);
  });
});

describe('en la vista de sistema', () => {
  it('una chispa va del cinturón al planeta y se apaga', () => {
    const { world, star, p } = setup();
    const b = belt(world, star);
    const alarms = new PlanetAlarms();
    alarms.observe([p], 0);
    beltStrike(world, rules, p, star, b, 0, () => 0.99);
    alarms.observe([p], 1);
    expect(alarms.beltSpark(p.id, 1.1)).not.toBeNull();
    const fills: string[] = [];
    alarms.drawBeltSpark(pixels(fills), 10, 10, 50, 50, 3, 0.2);
    expect(fills).toContain('#fff1d0');
    expect(alarms.beltSpark(p.id, 1 + BELT_SPARK_SECONDS + 0.1)).toBeNull();
  });

  it('el bombardeo salpica el planeta de destellos', () => {
    const fills: string[] = [];
    new PlanetAlarms().drawBombardment(pixels(fills), 1, 50, 50, 4, 3.1);
    expect(fills.length).toBeGreaterThan(0);
  });
});
