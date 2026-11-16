// Vista geopolítica (fase 8): regla pura (rules/geo.ts), puente (sim/geo.ts) y capa del mapa
// (render/geoLayer.ts). Una civilización sola pinta su zona y nada más; entre dos gana la más
// fuerte; con fuerzas parecidas sale disputada; una civilización muerta desaparece del velo.
import { beforeEach, describe, expect, it } from 'vitest';
import { rules } from '../src/rules/config';
import { COMPOSITION_LENGTH } from '../src/rules/groups';
import {
  geoAt,
  influenceAt,
  influenceRadius,
  systemStrength,
  type GeoSource,
} from '../src/rules/geo';
import { stageIndex } from '../src/rules/life';
import { withLaws } from '../src/rules/laws';
import { Camera } from '../src/render/camera';
import { civColor } from '../src/render/civLayer';
import {
  GeoOverlay,
  SAMPLE_PX,
  changesGeo,
  geoSamples,
  pairKey,
  rivalStripe,
} from '../src/render/geoLayer';
import { GEO_LABEL, GridOverlay } from '../src/render/gridLayer';
import { setViewSize } from '../src/render/screen';
import { UiFrame } from '../src/render/ui/widgets';
import type { Body } from '../src/sim/bodies';
import { createCiv, killCiv, type Civ } from '../src/sim/civ';
import { geoSources } from '../src/sim/geo';
import { startLife } from '../src/sim/life';
import { formPlanets, reclassify } from '../src/sim/planets';
import { addStar, createWorld, drainEvents, type World } from '../src/sim/world';
import { RecordingPainter } from './helpers/recordingPainter';

const big = withLaws(rules, { ...rules.laws, mapSize: 2 });
const src = (civId: number, x: number, strength = 10, radius = 8): GeoSource => ({
  civId,
  x,
  y: 0,
  strength,
  radius,
});

beforeEach(() => setViewSize(384, 256));

describe('regla de la influencia', () => {
  it('una civilización sola pinta su zona y nada más', () => {
    const s = [src(1, 0)];
    expect(geoAt(s, 3, 0, big)).toEqual({ civId: 1, rival: null });
    expect(geoAt(s, 8.5, 0, big)).toBeNull();
  });

  it('entre dos, gana la más fuerte (más planetas y población)', () => {
    const strong = systemStrength(1e9, 3, big);
    const weak = systemStrength(1e6, 1, big);
    expect(strong).toBeGreaterThan(weak);
    const s = [src(1, 0, strong, 10), src(2, 10, weak, 10)];
    expect(geoAt(s, 5, 0, big)!.civId).toBe(1);
  });

  it('con fuerzas parecidas, toda la zona compartida sale disputada; fuera de ella, no', () => {
    const s = [src(1, 0, 10, 10), src(2, 10, 9, 10)];
    expect(9 / 10).toBeGreaterThanOrEqual(big.geo.disputedShare);
    expect(geoAt(s, 5, 0, big)).toEqual({ civId: 1, rival: 2 });
    // Cerca de la primera, pero aún al alcance de la segunda: sigue disputada (no es una línea).
    expect(geoAt(s, 1, 0, big)).toEqual({ civId: 1, rival: 2 });
    // Donde la segunda ya no llega, no.
    expect(geoAt(s, -0.5, 0, big)).toEqual({ civId: 1, rival: null });
  });

  it('si una es mucho más fuerte, lo compartido es suyo sin disputa', () => {
    const s = [src(1, 0, 20, 10), src(2, 10, 5, 10)];
    expect(geoAt(s, 5, 0, big)).toEqual({ civId: 1, rival: null });
  });

  it('la influencia baja con la distancia y es cero en su radio', () => {
    const s = src(1, 0, 10, 8);
    expect(influenceAt(s, 0, 0)).toBe(10);
    expect(influenceAt(s, 4, 0)).toBeCloseTo(5, 9);
    expect(influenceAt(s, 8, 0)).toBe(0);
  });

  it('la fuerza crece con el logaritmo de la población y un punto por planeta', () => {
    const own = big.geo.systemPoints;
    expect(own).toBeGreaterThan(0); // un sistema sin planetas suyos también tiene su zona
    expect(systemStrength(999, 0, big)).toBeCloseTo(own + 3 * big.geo.popWeight, 9);
    expect(systemStrength(0, 2, big)).toBe(own + 2 * big.geo.planetPoints);
  });

  it('el radio crece con las etapas desde Espacial', () => {
    const space = stageIndex(big.geo.fromStage, big);
    expect(influenceRadius(0, space - 1, big)).toBe(big.geo.baseCells);
    expect(influenceRadius(0, space, big)).toBe(big.geo.baseCells);
    expect(influenceRadius(0, space + 2, big)).toBe(big.geo.baseCells + 2 * big.geo.perStageCells);
  });
});

function star(world: World, x: number, y: number): Body {
  const composition = new Array<number>(COMPOSITION_LENGTH).fill(0);
  composition[0] = 70;
  composition[3] = 2;
  composition[4] = 2;
  return addStar(world, { mass: 1, x, y, composition }, big);
}

function civAt(world: World, host: Body): Civ {
  const p = formPlanets(world, big, host, 1)[0]!;
  p.cls = 'rocky';
  p.distance = 1;
  p.bars = { iron: 0.2, rock: 0.4, water: 0.3, gases: 0.05, carbon: 0.05 };
  p.elements = [1, 6, 7, 8, 13, 14, 15, 16, 22, 26, 29, 47, 50, 57, 78, 79, 92];
  reclassify(world, big, p, host);
  startLife(world, p, host);
  const civ = createCiv(world, big, p, host)!;
  civ.stage = stageIndex('space', big);
  drainEvents(world);
  return civ;
}

describe('fuentes del estado', () => {
  it('un sistema por cada uno de sus sistemas; una civilización muerta desaparece del velo', () => {
    const world = createWorld(big, 1);
    const a = civAt(world, star(world, 100, 100));
    const b = civAt(world, star(world, 200, 100));
    const all = geoSources(world, big);
    expect(all.map((s) => s.civId).sort()).toEqual([a.id, b.id].sort());
    killCiv(world, big, b, 'war');
    expect(geoSources(world, big).map((s) => s.civId)).toEqual([a.id]);
    expect(changesGeo('civ_died')).toBe(true);
  });

  it('solo se recalcula con eventos de civilizaciones', () => {
    for (const t of ['civ_claimed', 'war', 'civ_stage', 'civ_died', 'civ_born']) {
      expect(changesGeo(t), t).toBe(true);
    }
    for (const t of ['star_born', 'supernova', 'gas_painted']) expect(changesGeo(t), t).toBe(false);
  });
});

describe('capa del mapa', () => {
  it('muestras a baja resolución: lo de fuera de su zona queda vacío', () => {
    const cam = new Camera(512, 512);
    cam.centerOn(0, 0);
    const { cols, rows, cells } = geoSamples([src(1, 0, 10, 8)], cam, big);
    expect(cols).toBe(Math.ceil(384 / SAMPLE_PX));
    expect(rows).toBe(Math.ceil(256 / SAMPLE_PX));
    expect(cells.some((c) => c?.civId === 1)).toBe(true);
    expect(cells.some((c) => c === null)).toBe(true);
  });

  it('se ve al alejarse o desde la grilla, y nunca sin civilizaciones', () => {
    const world = createWorld(big, 1);
    const geo = new GeoOverlay();
    const cam = new Camera(512, 512);
    expect(geo.shown(world, cam, big, true)).toBe(false);
    civAt(world, star(world, 100, 100));
    cam.zoom = 1;
    expect(geo.shown(world, cam, big, false)).toBe(false);
    expect(geo.shown(world, cam, big, true)).toBe(true);
    cam.zoom = big.geo.showBelowZoom;
    expect(geo.shown(world, cam, big, false)).toBe(true);
  });

  it('pinta el color de su bandera; disputada, con rayas de los dos', () => {
    const world = createWorld(big, 1);
    const a = civAt(world, star(world, 100, 100));
    const b = civAt(world, star(world, 108, 100));
    // Misma fuerza: el medio queda disputado.
    const cam = new Camera(512, 512);
    cam.zoom = 1;
    cam.centerOn(104, 100);
    const p = new RecordingPainter();
    new GeoOverlay().draw(p, cam, world, big, 0, true);
    const colors = new Set(p.rects.map((r) => r.color));
    expect(colors.has(civColor(a))).toBe(true);
    expect(colors.has(civColor(b))).toBe(true);
  });

  it('las rayas van en diagonal y la pareja no depende del orden', () => {
    expect(rivalStripe(0, 0)).toBe(true);
    expect(rivalStripe(1, 0)).toBe(false);
    expect(rivalStripe(2, 1)).toBe(true);
    expect(pairKey(3, 7)).toBe(pairKey(7, 3));
  });

  it('una guerra reciente entre las dos hace parpadear su zona disputada', () => {
    const world = createWorld(big, 1);
    const geo = new GeoOverlay();
    geo.onEvent({ type: 'war', year: 0, winnerId: 4, loserId: 2 });
    expect(geo.atWar(world, big, 2, 4)).toBe(true);
    world.year = big.geo.warMy * 1e6 + 1;
    expect(geo.atWar(world, big, 2, 4)).toBe(false);
  });

  it('en la leyenda de la grilla, una fila la enciende y la apaga', () => {
    const grid = new GridOverlay();
    grid.toggle();
    const ui = new UiFrame();
    const state: Record<string | symbol, unknown> = { fillStyle: '', globalAlpha: 1 };
    const ctx = new Proxy(state, {
      get: (t, k) => (k in t ? t[k] : () => undefined),
      set: (t, k, v) => ((t[k] = v), true),
    }) as unknown as CanvasRenderingContext2D;
    grid.drawLegend(ctx, ui, big, false);
    expect(grid.geoOn).toBe(false);
    ui.buttons.find((b) => b.id === 'grid:geo')!.onPress();
    expect(grid.geoOn).toBe(true);
    expect(GEO_LABEL.length).toBeGreaterThan(0);
  });
});
