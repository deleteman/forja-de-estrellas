// Zoom de la vista de sistema: escala las órbitas desde la estrella, deja quieto el punto bajo el
// dedo, no se sale de sus límites y arrastrar el fondo la mueve.
import { describe, expect, it } from 'vitest';
import { rules } from '../src/rules/config';
import {
  distanceForRadius,
  radiusForDistance,
  type SystemFrame,
} from '../src/render/systemGeometry';
import { SYSTEM_MAX_ZOOM, SystemZoom } from '../src/render/systemZoom';
import { UiFrame } from '../src/render/ui/widgets';

const BASE: SystemFrame = { cx: 186, cy: 134, rMin: 12, rMax: 82, scale: 1 };

describe('zoom de la vista de sistema', () => {
  it('sin zoom el marco no cambia', () => {
    const z = new SystemZoom();
    expect(z.apply(BASE)).toEqual(BASE);
  });

  it('con zoom, las órbitas se separan y la distancia de un radio sigue siendo la misma', () => {
    const z = new SystemZoom();
    z.apply(BASE);
    z.zoomAt(BASE.cx, BASE.cy, 3);
    const f = z.apply(BASE);
    expect(f.rMax).toBe(BASE.rMax * 3);
    expect(f.rMin).toBe(BASE.rMin * 3);
    const d = 1.2;
    expect(radiusForDistance(d, f, rules)).toBeCloseTo(3 * radiusForDistance(d, BASE, rules), 6);
    expect(distanceForRadius(radiusForDistance(d, f, rules), f, rules)).toBeCloseTo(d, 6);
  });

  it('el punto bajo el dedo se queda quieto', () => {
    const z = new SystemZoom();
    z.apply(BASE);
    const sx = BASE.cx + 30;
    const sy = BASE.cy - 20;
    z.zoomAt(sx, sy, 2.5);
    const f = z.apply(BASE);
    // Ese punto de pantalla estaba a (30, -20) del centro: ahora el centro está a 2,5 veces.
    expect(sx - f.cx).toBeCloseTo(30 * 2.5, 6);
    expect(sy - f.cy).toBeCloseTo(-20 * 2.5, 6);
  });

  it('entre 1 y el máximo; sin zoom no se mueve y con zoom no se pasa del borde', () => {
    const z = new SystemZoom();
    z.apply(BASE);
    z.zoomAt(0, 0, 100);
    expect(z.zoom).toBe(SYSTEM_MAX_ZOOM);
    z.zoomAt(0, 0, 0.1);
    expect(z.zoom).toBe(1);
    z.panBy(50, 50);
    expect([z.panX, z.panY]).toEqual([0, 0]);
    z.zoomAt(BASE.cx, BASE.cy, 2);
    z.panBy(1000, -1000);
    expect(z.panX).toBe(BASE.rMax);
    expect(z.panY).toBe(-BASE.rMax);
    z.reset();
    expect(z.apply(BASE)).toEqual(BASE);
  });

  it('el fondo de la vista es un panel que se arrastra; lo de encima se lo traga', () => {
    const ui = new UiFrame();
    const z = new SystemZoom();
    z.apply(BASE);
    z.zoomAt(BASE.cx, BASE.cy, 2);
    ui.panel({ x: 0, y: 0, w: 400, h: 256, onPan: (dx, dy) => z.panBy(dx, dy) });
    ui.panel({ x: 200, y: 40, w: 100, h: 100 });
    expect(ui.panelAt(250, 80)?.onPan).toBeUndefined();
    ui.panelAt(20, 20)?.onPan?.(10, -5);
    expect([z.panX, z.panY]).toEqual([10, -5]);
  });
});
