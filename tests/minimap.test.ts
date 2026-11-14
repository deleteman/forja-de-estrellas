// Cámara sin límites y minimapa (fase 8): en el infinito la cámara se aleja hasta FAR_ZOOM y se
// mueve sin bordes; el minimapa sale con la cámara lejos, abarca todo lo creado y lleva adonde se
// toca; «volver al centro» vuelve a la zona del principio.
import { beforeEach, describe, expect, it } from 'vitest';
import { rules } from '../src/rules/config';
import { infiniteSizeIndex, withLaws } from '../src/rules/laws';
import { Camera, FAR_ZOOM } from '../src/render/camera';
import {
  MINIMAP_SNAP_PX,
  MINIMAP_ZOOM,
  fromMinimap,
  minimapTarget,
  minimapLayout,
  minimapShown,
  minimapView,
  toMinimap,
} from '../src/render/ui/minimap';
import { setViewSize, VIEW_W } from '../src/render/screen';
import { MIN_BUTTON, contains } from '../src/render/ui/widgets';
import { barTop } from '../src/render/ui/hud';
import { addGasAt, cellKey } from '../src/sim/gas';
import { addStar, createWorld } from '../src/sim/world';

const inf = withLaws(rules, { ...rules.laws, mapSize: infiniteSizeIndex(rules) });

beforeEach(() => {
  setViewSize(384, 256);
});

describe('cámara', () => {
  it('con bordes, un mapa grande deja alejarse hasta verlo entero y empieza en su centro', () => {
    const cam = new Camera(512, 512);
    expect(cam.minZoom).toBeCloseTo(384 / (512 * 4), 6);
    const [cx, cy] = cam.center;
    expect(cx).toBeCloseTo(256, 6);
    expect(cy).toBeCloseTo(256, 6);
    cam.panBy(1e6, 1e6);
    expect([cam.x, cam.y]).toEqual([0, 0]);
  });

  it('en el infinito no hay bordes y se aleja hasta FAR_ZOOM', () => {
    const cam = new Camera(128, 96, true);
    cam.zoomAt(0, 0, 0.0001);
    expect(cam.zoom).toBe(FAR_ZOOM);
    cam.panBy(1e5, 1e5);
    expect(cam.x).toBeLessThan(-1000);
    cam.home();
    expect(cam.center[0]).toBeCloseTo(64, 6);
    expect(cam.center[1]).toBeCloseTo(48, 6);
  });

  it('en el infinito lo que se ve no pasa del tope del gas (allí no se puede pintar)', () => {
    const w = createWorld(inf, 1);
    const cam = new Camera(128, 96, true, w.gas);
    cam.zoomAt(0, 0, FAR_ZOOM);
    const v = cam.viewCells;
    for (let i = 0; i < 100; i++) cam.panBy(-1e5, -1e5);
    expect(cam.x + v.w).toBeCloseTo(w.gas.maxX, 6);
    expect(cam.y + v.h).toBeCloseTo(w.gas.maxY, 6);
    cam.centerOn(-1e9, -1e9);
    expect(cam.x).toBeCloseTo(w.gas.minX, 6);
    expect(cam.y).toBeCloseTo(w.gas.minY, 6);
    // Toda celda que se ve se puede pintar, también acercándose en el borde.
    cam.zoomAt(0, 0, 1);
    expect(cam.x).toBeGreaterThanOrEqual(w.gas.minX);
    // Dentro del tope se mueve igual que siempre.
    cam.centerOn(30000, -20000);
    expect(cam.center).toEqual([30000, -20000]);
  });
});

describe('minimapa', () => {
  it('solo en el infinito y con la cámara lejos', () => {
    const w = createWorld(inf, 1);
    const cam = new Camera(128, 96, true);
    expect(minimapShown(w, cam)).toBe(false);
    cam.zoomAt(0, 0, MINIMAP_ZOOM);
    expect(minimapShown(w, cam)).toBe(true);
    const bounded = createWorld(rules, 1);
    const big = new Camera(512, 512);
    big.zoomAt(0, 0, 0.01);
    expect(minimapShown(bounded, big)).toBe(false);
  });

  it('abajo a la derecha encima de la barra, con el botón del centro a su izquierda', () => {
    for (const [vw, vh] of [
      [384, 256],
      [640, 256],
    ]) {
      setViewSize(vw!, vh!);
      const { map, home } = minimapLayout();
      // A la izquierda de la columna de botones de la derecha.
      expect(map.x + map.w).toBeLessThanOrEqual(VIEW_W - MIN_BUTTON - 2);
      expect(map.y + map.h).toBeLessThanOrEqual(barTop() - 1);
      expect(home.x + home.w).toBeLessThanOrEqual(map.x);
      expect(home.w).toBe(MIN_BUTTON);
      expect(home.y + home.h).toBe(map.y + map.h);
    }
  });

  it('abarca todo lo creado y lo que se ve, sin deformar', () => {
    const w = createWorld(inf, 1);
    addGasAt(w.gas, cellKey(-3000, 200), 1, [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    addStar(w, { mass: 1, x: 4000, y: -900 }, inf);
    const cam = new Camera(128, 96, true);
    const v = minimapView(w, cam, 98, 62);
    for (const [x, y] of [
      [-3000, 200],
      [4000, -900],
      [0, 0],
      [128, 96],
    ] as const) {
      const [px, py] = toMinimap(v, x, y);
      expect(px).toBeGreaterThanOrEqual(0);
      expect(px).toBeLessThanOrEqual(98);
      expect(py).toBeGreaterThanOrEqual(0);
      expect(py).toBeLessThanOrEqual(62);
    }
  });

  it('tocar un punto del minimapa da la celda que se ve en él', () => {
    const w = createWorld(inf, 1);
    addStar(w, { mass: 1, x: 2500, y: 700 }, inf);
    const v = minimapView(w, new Camera(128, 96, true), 98, 62);
    const [px, py] = toMinimap(v, 2500, 700);
    const [x, y] = fromMinimap(v, px, py);
    expect(x).toBeCloseTo(2500, 6);
    expect(y).toBeCloseTo(700, 6);
  });

  it('tocar junto a lo creado lleva justo encima, aunque cada píxel abarque cientos de celdas', () => {
    const w = createWorld(inf, 1);
    const star = addStar(w, { mass: 1, x: 30000, y: 20000 }, inf);
    const cam = new Camera(128, 96, true, w.gas);
    cam.zoomAt(0, 0, MINIMAP_ZOOM);
    const v = minimapView(w, cam, 98, 62);
    expect(v.scale).toBeGreaterThan(cam.viewCells.h); // un píxel es más que la vista entera
    // El dedo cae un par de píxeles al lado de la estrella.
    const [px, py] = toMinimap(v, star.x, star.y);
    const [wx, wy] = fromMinimap(v, px + 2, py - 1);
    expect(minimapTarget(w, wx, wy, MINIMAP_SNAP_PX * v.scale)).toEqual([star.x, star.y]);
    // Sin estrellas cerca, el trozo de gas más cercano; sin nada, el punto tocado.
    addGasAt(w.gas, cellKey(-5000, 100), 1, [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    const [gx, gy] = minimapTarget(w, -5100, 150, 1000);
    expect(Math.abs(gx + 5000)).toBeLessThanOrEqual(w.gas.size);
    expect(Math.abs(gy - 100)).toBeLessThanOrEqual(w.gas.size);
    expect(minimapTarget(w, 90000, 90000, 1000)).toEqual([90000, 90000]);
  });

  it('el botón y el minimapa no tapan la barra de poderes', () => {
    const { map, home } = minimapLayout();
    const barY = barTop();
    expect(contains(map, map.x + 1, barY)).toBe(false);
    expect(contains(home, home.x + 1, barY)).toBe(false);
  });
});
