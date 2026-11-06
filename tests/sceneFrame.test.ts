// Qué fotograma de escena se pide al render según lo que está abierto (render/sceneFrame.ts) y la
// tabla de fichas (render/ui/sheets.ts): una entrada por ficha, y se cierra si lo que enseña ya no
// existe.
import { describe, expect, it } from 'vitest';
import { rules } from '../src/rules/config';
import { Camera } from '../src/render/camera';
import { sceneFrame, type FrameState } from '../src/render/sceneFrame';
import type { RegionLayers } from '../src/render/region/drawRegion';
import type { SystemScene } from '../src/render/screens/systemView';
import { SHEETS, drawSheet, type SheetEnv } from '../src/render/ui/sheets';
import { UiFrame } from '../src/render/ui/widgets';
import { createWorld } from '../src/sim/world';

const world = createWorld(rules, 5);

function state(more: Partial<FrameState> = {}): FrameState {
  return {
    world,
    rules,
    clock: 1,
    orbitClock: 2,
    onMap: false,
    region: {
      camera: new Camera(rules.map.cols, rules.map.rows),
      selected: undefined,
      layers: {} as RegionLayers,
      shake: [0, 0],
    },
    system: { view: { paint: () => undefined }, scene: null },
    surface: null,
    viewW: 384,
    viewH: 256,
    perf: false,
    ...more,
  };
}

describe('el fotograma de la escena', () => {
  it('en el mapa, la región con su cámara y su sacudida', () => {
    const f = sceneFrame(state({ onMap: true, perf: true }));
    expect(f.view).toBe('region');
    if (f.view !== 'region') return;
    expect(f.clock).toBe(1);
    expect(f.orbitClock).toBe(2);
    expect(f.perf).toBe(true);
  });

  it('con la escena del sistema preparada, el sistema', () => {
    const scene = {} as SystemScene;
    const f = sceneFrame(state({ system: { view: { paint: () => undefined }, scene } }));
    expect(f.view).toBe('system');
    if (f.view === 'system') expect(f.scene).toBe(scene);
  });

  it('con el suelo de la superficie para otro render, la superficie con la semilla del mapa', () => {
    const surface = { cell: 16, top: 0 } as unknown as NonNullable<FrameState['surface']>;
    const f = sceneFrame(state({ surface }));
    expect(f.view).toBe('surface');
    if (f.view !== 'surface') return;
    expect(f.mapSeed).toBe(world.mapSeed);
    expect(f.cell).toBe(16);
    expect([f.viewW, f.viewH]).toEqual([384, 256]);
  });

  it('si no, el lienzo de la interfaz lo pinta todo', () => {
    expect(sceneFrame(state())).toEqual({ view: 'canvas' });
  });
});

describe('las fichas', () => {
  const env = (): SheetEnv => ({
    ctx: {} as CanvasRenderingContext2D,
    ui: new UiFrame(),
    world,
    rules,
    clock: 0,
    inSystem: false,
    systemSheetView: { page: 0 },
    close: () => undefined,
    nameStar: () => undefined,
    openSystem: () => undefined,
    namePlanet: () => undefined,
    nameCiv: () => undefined,
    openSurface: () => undefined,
    closePlanet: () => undefined,
  });

  it('una entrada por tipo de ficha', () => {
    expect(Object.keys(SHEETS).sort()).toEqual(['gas', 'planet', 'star', 'system']);
  });

  it('si lo que enseñaba ya no existe, piden cerrarse', () => {
    expect(drawSheet({ kind: 'star', id: 999 }, env())).toBe(false);
    expect(drawSheet({ kind: 'planet', id: 999 }, env())).toBe(false);
    expect(drawSheet({ kind: 'system', id: 999 }, env())).toBe(false);
  });
});
