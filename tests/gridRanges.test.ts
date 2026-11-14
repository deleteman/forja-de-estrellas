// Modo grilla del mapa: qué celdas caen dentro de cada rango, la leyenda y el aviso de los rangos
// que quedan dentro de la gravedad (no alcanzan estrellas sueltas que se queden quietas).
import { describe, expect, it } from 'vitest';
import { rules } from '../src/rules/config';
import { gravityReach } from '../src/rules/physics';
import { COMPOSITION_LENGTH } from '../src/rules/groups';
import { GridOverlay, legendLines } from '../src/render/gridLayer';
import {
  RANGES,
  insideGravity,
  rangeLabel,
  rangeMask,
  stableDistance,
  type RangeDef,
} from '../src/render/ranges';
import { addStar, createWorld, step } from '../src/sim/world';
import { UiFrame } from '../src/render/ui/widgets';
import { Camera } from '../src/render/camera';
import { infiniteSizeIndex, withLaws } from '../src/rules/laws';
import { RecordingPainter } from './helpers/recordingPainter';

const byId = (id: string): RangeDef => RANGES.find((r) => r.id === id)!;

function star(x: number, y: number, mass = 1) {
  const world = createWorld(rules, 1);
  const c = new Array<number>(COMPOSITION_LENGTH).fill(0);
  c[0] = 70;
  return { world, body: addStar(world, { mass, x, y, composition: c }, rules) };
}

describe('rangos del modo grilla', () => {
  it('cada rango lee sus celdas de rules.json', () => {
    expect(byId('gravity').cells(rules)).toEqual([0, rules.physics.gravityRange]);
    expect(byId('gravity_fade').cells(rules)).toEqual([
      rules.physics.gravityRange,
      rules.physics.gravityRange + rules.physics.gravityFade,
    ]);
    expect(byId('panspermia').cells(rules)).toEqual([0, rules.life.panspermia.reachCells]);
    expect(byId('supernova').cells(rules)).toEqual([0, rules.life.supernovaDangerCells]);
    expect(byId('capture').cells(rules)).toEqual([0, rules.multiples.captureCells]);
  });

  it('la máscara marca las celdas cuyo centro está a esa distancia o menos', () => {
    const { body } = star(20.5, 20.5);
    const mask = rangeMask(byId('gravity'), [body], rules, 64, 64);
    const R = rules.physics.gravityRange;
    expect(mask[20 * 64 + 20]).toBe(1);
    expect(mask[20 * 64 + 20 + R]).toBe(1);
    expect(mask[20 * 64 + 20 + R + 1]).toBe(0);
    // Un círculo, no un cuadrado: la esquina queda fuera.
    expect(mask[(20 + R) * 64 + 20 + R]).toBe(0);
  });

  it('la gravedad que se apaga es el anillo que no cubre la plena de ninguna estrella', () => {
    const { body } = star(20.5, 20.5);
    const full = rangeMask(byId('gravity'), [body], rules, 64, 64);
    const fade = rangeMask(byId('gravity_fade'), [body], rules, 64, 64);
    for (let i = 0; i < full.length; i++) expect(full[i]! & fade[i]!).toBe(0);
    expect(fade[20 * 64 + 20 + rules.physics.gravityRange + 1]).toBe(1);
    expect(fade[20 * 64 + 20 + stableDistance(rules) + 1]).toBe(0);
  });

  it('los rangos de vida solo salen de estrellas vivas', () => {
    const { body } = star(20.5, 20.5);
    body.phase = 'white_dwarf';
    expect(rangeMask(byId('panspermia'), [body], rules, 64, 64).some((v) => v === 1)).toBe(false);
    expect(rangeMask(byId('gravity'), [body], rules, 64, 64).some((v) => v === 1)).toBe(true);
  });

  it('etiquetas con sus celdas', () => {
    expect(rangeLabel(byId('panspermia'), rules)).toBe(
      `panspermia: ${rules.life.panspermia.reachCells}`,
    );
    const [lo, hi] = byId('gravity_fade').cells(rules);
    expect(rangeLabel(byId('gravity_fade'), rules)).toBe(
      `gravedad se apaga: ${lo} a ${hi} (más con masa)`,
    );
    expect(rangeLabel(byId('capture'), rules)).toContain('2,5');
  });
});

describe('los rangos frente a la gravedad', () => {
  it('a menos de stableDistance dos estrellas aún se atraen; a esa distancia ya no', () => {
    expect(gravityReach(stableDistance(rules) - 0.01, rules)).toBeGreaterThan(0);
    expect(gravityReach(stableDistance(rules), rules)).toBe(0);
  });

  it('con rules.json, la panspermia llega más allá de la gravedad', () => {
    expect(insideGravity(byId('panspermia'), rules)).toBe(false);
  });

  it('la expansión interestelar ya no tiene rango: va con naves sin límite (fase 8)', () => {
    expect(RANGES.some((d) => d.id === 'expansion')).toBe(false);
  });

  it('marca los rangos que caen dentro de la gravedad (y nunca los de gravedad)', () => {
    const r = structuredClone(rules);
    r.physics.gravityRange = 6;
    r.physics.gravityFade = 4;
    r.life.panspermia.reachCells = 6;
    expect(insideGravity(byId('panspermia'), r)).toBe(true);
    expect(insideGravity(byId('gravity'), r)).toBe(false);
    expect(insideGravity(byId('gravity_fade'), r)).toBe(false);
    expect(legendLines(r, false)[1]).toContain('de 10 celdas');
    r.life.panspermia.reachCells = 12;
    r.life.supernovaDangerCells = 12;
    r.multiples.captureCells = 12;
    expect(legendLines(r, false)).toEqual(['toca una estrella: solo la suya']);
  });

  it('dos estrellas sueltas dentro de la gravedad plena acaban cayendo una sobre otra', () => {
    const { world, body: a } = star(30, 30);
    const c = new Array<number>(COMPOSITION_LENGTH).fill(0);
    c[0] = 70;
    const R = rules.physics.gravityRange;
    const b = addStar(world, { mass: 1, x: 30 + R, y: 30, composition: c }, rules);
    for (let i = 0; i < 600; i++) step(world, rules);
    const gone = !world.bodies.includes(a) || !world.bodies.includes(b);
    const bound = a.systemId !== undefined && a.systemId === b.systemId;
    const close = Math.hypot(a.x - b.x, a.y - b.y) < R / 2;
    expect(gone || bound || close).toBe(true);
  });
});

describe('el modo grilla se enciende y se apaga', () => {
  it('empieza oculto; el botón lo muestra y lo oculta; cada rango se apaga en la leyenda', () => {
    const grid = new GridOverlay();
    expect(grid.open).toBe(false);
    grid.toggle();
    expect(grid.open).toBe(true);
    expect(grid.isOn('gravity')).toBe(true);
    expect(grid.isOn('capture')).toBe(false);
    grid.toggleRange('gravity');
    expect(grid.isOn('gravity')).toBe(false);
    grid.toggleRange('gravity');
    expect(grid.isOn('gravity')).toBe(true);
    grid.toggle();
    expect(grid.open).toBe(false);
  });
});

describe('la leyenda de la grilla se pliega', () => {
  it('empieza desplegada; tocar la cabecera la pliega y tocar la barrita la despliega', () => {
    const grid = new GridOverlay();
    grid.toggle();
    const ui = new UiFrame();
    grid.drawLegend(fakeCtx(), ui, rules, false);
    expect(ui.buttons.some((b) => b.id === 'grid:gravity')).toBe(true);
    const tall = ui.panels[0]!.h;
    ui.buttons.find((b) => b.id === 'grid:legend')!.onPress();
    expect(grid.collapsed).toBe(true);

    const small = new UiFrame();
    grid.drawLegend(fakeCtx(), small, rules, false);
    // Plegada no hay filas de rangos y ocupa una sola fila.
    expect(small.buttons.map((b) => b.id)).toEqual(['grid:legend']);
    expect(small.buttons[0]!.h).toBeLessThan(tall / 4);
    small.buttons[0]!.onPress();
    expect(grid.collapsed).toBe(false);
    // Plegar no cambia qué rangos se ven en el mapa.
    expect(grid.isOn('gravity')).toBe(true);
  });
});

function fakeCtx(): CanvasRenderingContext2D {
  const state: Record<string | symbol, unknown> = { fillStyle: '', globalAlpha: 1 };
  return new Proxy(state, {
    get: (t, k) => (k in t ? t[k] : () => undefined),
    set: (t, k, v) => ((t[k] = v), true),
  }) as unknown as CanvasRenderingContext2D;
}

describe('la gravedad de cada cuerpo, con su masa', () => {
  it('la zona de un agujero negro es más grande que la de una estrella', () => {
    const world = createWorld(rules, 1);
    const sun = addStar(world, { mass: 1, x: 20, y: 30 }, rules);
    const hole = addStar(world, { mass: 25, x: 60, y: 30, phase: 'black_hole' }, rules);
    expect(byId('gravity').cells(rules, sun)).toEqual([0, rules.physics.gravityRange]);
    const [, big] = byId('gravity').cells(rules, hole);
    // √25 = 5, con el tope de reachByMass.maxScale.
    expect(big).toBeCloseTo(
      rules.physics.gravityRange * Math.min(5, rules.physics.reachByMass.maxScale),
    );
    expect(big).toBeGreaterThan(rules.physics.gravityRange);
    const { cols, rows } = world.gas;
    const mask = rangeMask(byId('gravity'), [hole], rules, cols, rows);
    expect(mask[30 * cols + 60 + Math.floor(big) - 1]).toBe(1);
    const small = rangeMask(byId('gravity'), [sun], rules, cols, rows);
    expect(small[30 * cols + 20 + rules.physics.gravityRange + 2]).toBe(0);
  });
});

describe('la grilla sigue a la cámara (bugs.md)', () => {
  const inf = withLaws(rules, { ...rules.laws, mapSize: infiniteSizeIndex(rules) });

  /** La grilla con la gravedad encendida, en una cámara que mira a (x, y) con ese zoom. */
  function drawAt(infinite: boolean, x: number, y: number, zoom: number) {
    const r = infinite ? inf : rules;
    const world = createWorld(r, 1);
    const star = addStar(world, { mass: 1, x, y }, r);
    const cam = infinite ? new Camera(128, 96, true) : new Camera(96, 64);
    cam.zoomAt(0, 0, zoom);
    cam.centerOn(x, y);
    const grid = new GridOverlay();
    grid.toggle();
    const p = new RecordingPainter();
    grid.draw(p, cam, world, withLaws(r, world.laws, world.gas), undefined);
    const [sx, sy] = cam.toScreen(star.x, star.y);
    const gravity = p.rects.filter((q) => q.color === byId('gravity').color);
    return { p, sx, sy, gravity };
  }

  it('en el infinito, lejos de la zona del principio, se ven los rangos y las líneas', () => {
    const { p, sx, sy, gravity } = drawAt(true, 3000, -800, 1);
    expect(gravity.length).toBeGreaterThan(0);
    expect(gravity.every((q) => Math.abs(q.x - sx) < 100 && Math.abs(q.y - sy) < 100)).toBe(true);
    expect(p.rects.some((q) => q.color === '#8090ff')).toBe(true);
  });

  it('muy lejos, los rangos son anillos alrededor del cuerpo (y no millones de celdas)', () => {
    const { p, gravity } = drawAt(true, 3000, -800, 1 / 4);
    expect(gravity.length).toBeGreaterThan(0);
    expect(p.rects.length).toBeLessThan(2000);
  });

  it('con bordes, igual que siempre: solo dentro del mapa', () => {
    const { gravity, sx, sy } = drawAt(false, 48, 32, 1);
    expect(gravity.length).toBeGreaterThan(0);
    expect(gravity.every((q) => Math.abs(q.x - sx) < 100 && Math.abs(q.y - sy) < 100)).toBe(true);
  });
});
