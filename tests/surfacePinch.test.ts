// El pellizco llega a la superficie (fase 11, hito 1): con dos dedos se hace zoom en lo que diga
// zoomTarget, y el dedo que ya arrastraba la superficie la suelta (si no, al volver a un dedo
// seguía arrastrando desde donde estaba y la vista daba un salto).
import { describe, expect, it } from 'vitest';
import { PointerInput, type InputHost, type Zoomable } from '../src/input/pointer';
import { VIEW_H, VIEW_W } from '../src/render/screen';
import { UiFrame } from '../src/render/ui/widgets';

type Handler = (e: unknown) => void;

function setup() {
  const handlers: Record<string, Handler> = {};
  const canvas = {
    addEventListener: (type: string, h: Handler) => (handlers[type] = h),
    getBoundingClientRect: () => ({ left: 0, top: 0, width: VIEW_W, height: VIEW_H }),
  } as unknown as HTMLCanvasElement;
  const ui = new UiFrame();
  const drops: number[] = [];
  const drags: number[] = [];
  ui.draggable({
    x: 0,
    y: 0,
    w: VIEW_W,
    h: VIEW_H,
    id: 'surface:map',
    onTap: () => undefined,
    onDrag: (sx) => drags.push(sx),
    onDrop: (sx) => drops.push(sx),
  });
  const zooms: number[] = [];
  const target: Zoomable = {
    zoom: 4,
    zoomAt: (_sx, _sy, z) => zooms.push(z),
    panBy: () => undefined,
  };
  const host = {
    ui,
    zoomTarget: () => target,
    onPointerDown: () => undefined,
    modal: () => true,
  } as unknown as InputHost;
  const input = new PointerInput(canvas, host);
  const ev = (id: number, x: number, y: number) => ({
    pointerId: id,
    clientX: x,
    clientY: y,
    pointerType: 'touch',
    button: 0,
    preventDefault: () => undefined,
  });
  return { input, handlers, ev, drops, drags, zooms };
}

describe('pellizco en la superficie', () => {
  it('el segundo dedo suelta el arrastre del primero y hace zoom', () => {
    const { handlers, ev, drops, drags, zooms } = setup();
    handlers.pointerdown!(ev(1, 100, 100));
    handlers.pointermove!(ev(1, 120, 100));
    expect(drags).toEqual([120]);
    handlers.pointerdown!(ev(2, 200, 100));
    expect(drops).toEqual([120]);
    handlers.pointermove!(ev(2, 240, 100));
    expect(zooms.at(-1)).toBeCloseTo(4 * (120 / 80));
    // Al levantar un dedo del pellizco, el otro no vuelve a arrastrar.
    handlers.pointerup!(ev(2, 240, 100));
    handlers.pointermove!(ev(1, 150, 100));
    expect(drags).toEqual([120]);
  });

  it('un dedo que no se había movido no suelta nada', () => {
    const { handlers, ev, drops } = setup();
    handlers.pointerdown!(ev(1, 100, 100));
    handlers.pointerdown!(ev(2, 200, 100));
    expect(drops).toEqual([]);
  });
});
