// Resolución lógica que sigue a la pantalla, y la interfaz cabiendo en cualquier proporción.
import { afterEach, describe, expect, it } from 'vitest';
import { wantsFullscreen } from '../src/input/orientation';
import { CATEGORIES, powersIn } from '../src/input/powers/registry';
import {
  BASE_H,
  BASE_W,
  MAX_H,
  MAX_W,
  VIEW_H,
  VIEW_W,
  fitToViewport,
  logicalSize,
  onViewResize,
  setViewSize,
} from '../src/render/screen';
import { pickerPerPage, pickerTile } from '../src/render/screens/elementPicker';
import { SHEET, powerBarLayout, sheetMaxH } from '../src/render/ui/hud';
import { planetSheetFit } from '../src/render/ui/planetSheet';
import { MIN_BUTTON, type Rect } from '../src/render/ui/widgets';
import { barTop } from '../src/render/ui/hud';
import { Camera } from '../src/render/camera';

afterEach(() => {
  setViewSize(BASE_W, BASE_H);
});

describe('resolución lógica', () => {
  it('en un móvil apaisado alargado la altura sigue en 256 y el ancho crece', () => {
    // 19,5:9, como un móvil actual en horizontal.
    expect(logicalSize(844, 390)).toEqual({ w: 554, h: 256 });
    expect(logicalSize(1152, 768)).toEqual({ w: 384, h: 256 });
  });

  it('el ancho no pasa de MAX_W y la altura no pasa de MAX_H', () => {
    expect(logicalSize(3000, 400).w).toBe(MAX_W);
    expect(logicalSize(400, 3000).h).toBe(MAX_H);
  });

  it('en una pantalla más cuadrada (tableta 4:3) crece la altura', () => {
    expect(logicalSize(1024, 768)).toEqual({ w: 384, h: 288 });
  });

  it('nunca baja de 384 × 256, y con tamaños raros usa el de base', () => {
    for (const [w, h] of [
      [800, 600],
      [2000, 900],
      [700, 700],
    ] as const) {
      const s = logicalSize(w, h);
      expect(s.w).toBeGreaterThanOrEqual(BASE_W);
      expect(s.h).toBeGreaterThanOrEqual(BASE_H);
    }
    expect(logicalSize(0, 0)).toEqual({ w: BASE_W, h: BASE_H });
  });

  it('con esa resolución el canvas llena la pantalla (sin bandas de más de un píxel)', () => {
    const [cssW, cssH] = [844, 390];
    const s = logicalSize(cssW, cssH);
    const fit = fitToViewport(cssW, cssH, s.w, s.h);
    expect(cssW - fit.width).toBeLessThanOrEqual(2);
    expect(cssH - fit.height).toBeLessThanOrEqual(2);
  });

  it('cambiar el tamaño avisa a quien escucha, y la cámara se reencuadra', () => {
    const seen: Array<[number, number]> = [];
    const off = onViewResize((w, h) => seen.push([w, h]));
    expect(setViewSize(554, 256)).toBe(true);
    expect(setViewSize(554, 256)).toBe(false);
    off();
    expect(seen).toEqual([[554, 256]]);
    expect(VIEW_W).toBe(554);
    const cam = new Camera(96, 64);
    cam.zoomAt(0, 0, 3);
    cam.panBy(-9999, 0);
    const [right] = cam.toScreen(96, 0);
    expect(right).toBeCloseTo(VIEW_W, 5);
  });
});

describe('pantalla completa', () => {
  it('solo se pide en móviles táctiles que no la tienen ya', () => {
    const base = { coarsePointer: true, standalone: false, alreadyFullscreen: false };
    expect(wantsFullscreen(base)).toBe(true);
    expect(wantsFullscreen({ ...base, coarsePointer: false })).toBe(false);
    expect(wantsFullscreen({ ...base, standalone: true })).toBe(false);
    expect(wantsFullscreen({ ...base, alreadyFullscreen: true })).toBe(false);
  });
});

describe.each([
  [384, 256],
  [554, 256],
  [640, 256],
  [384, 288],
])('la interfaz cabe en %i × %i', (w, h) => {
  const inside = (r: Rect) => r.x >= 0 && r.y >= 0 && r.x + r.w <= VIEW_W && r.y + r.h <= VIEW_H;

  it('barra de poderes, ficha y selector de elementos', () => {
    setViewSize(w, h);
    for (const c of CATEGORIES) {
      const layout = powerBarLayout(powersIn(c.id).length, CATEGORIES.length, 0);
      for (const s of layout.slots)
        expect(inside(s.rect), `${c.id} ${JSON.stringify(s.rect)}`).toBe(true);
    }
    expect(SHEET.x + SHEET.w).toBeLessThanOrEqual(VIEW_W - MIN_BUTTON - 2);
    expect(SHEET.y + sheetMaxH()).toBeLessThanOrEqual(barTop() - 2);
    expect(planetSheetFit(6, 2, 5, sheetMaxH()).h).toBeLessThanOrEqual(sheetMaxH());
    for (let i = 0; i < pickerPerPage(); i++) expect(inside(pickerTile(i))).toBe(true);
  });
});

describe('la cámara cubre siempre la pantalla', () => {
  it('en una pantalla alargada el zoom mínimo hace que el mapa llene el ancho', () => {
    setViewSize(554, 256);
    const cam = new Camera(96, 64);
    expect(cam.minZoom).toBeCloseTo(554 / 384, 6);
    cam.zoomAt(100, 100, 0.1);
    expect(cam.zoom).toBeCloseTo(cam.minZoom, 6);
    const [left, top] = cam.toScreen(0, 0);
    const [right, bottom] = cam.toScreen(96, 64);
    expect(left).toBeLessThanOrEqual(0);
    expect(top).toBeLessThanOrEqual(0);
    expect(right).toBeGreaterThanOrEqual(VIEW_W - 1e-6);
    expect(bottom).toBeGreaterThanOrEqual(VIEW_H - 1e-6);
  });

  it('si la pantalla crece con la cámara abierta, se acerca lo justo sin mover el centro', () => {
    const cam = new Camera(96, 64);
    const center = cam.toWorld(VIEW_W / 2, VIEW_H / 2);
    setViewSize(554, 256);
    cam.clamp();
    expect(cam.zoom).toBeCloseTo(cam.minZoom, 6);
    const after = cam.toWorld(VIEW_W / 2, VIEW_H / 2);
    expect(after[0]).toBeCloseTo(center[0], 6);
  });

  it('en la pantalla de siempre el zoom mínimo sigue siendo 1', () => {
    expect(new Camera(96, 64).minZoom).toBe(1);
  });
});
