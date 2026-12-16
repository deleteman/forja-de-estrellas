// Luces de noche de los pueblos (fase 11, anexo 2 §6): con gente a la vista se encienden las casas
// en las que hay alguien; sin ella, rules.surface.people.lights.share de las casas, siempre las mismas.
import { describe, expect, it } from 'vitest';
import { rules } from '../src/rules/config';
import { settlementLayout } from '../src/rules/settlementLayout';
import { litBuildings, townLights } from '../src/render/surface/townLights';
import { SURFACE_ENTITIES } from '../src/render/surface/registry';
import { SURFACE, type SurfaceMap } from '../src/rules/surface';
import { surfaceDecor } from '../src/rules/surfaceDecor';
import { STAGE_LOOKS, type LifeLayer } from '../src/rules/surfaceLife';
import { SurfaceFx } from '../src/render/surfaceFx';
import { townsEnv } from '../src/render/surfaceOverlay';
import { sceneColors, type SceneCiv, type SurfaceScene } from '../src/render/surfaceScene';
import type { DrawEnv } from '../src/render/surface/types';
import type { PixelCtx } from '../src/render/painter';

const stages = rules.life.stages.map((s) => s.id);
const COLS = 40;

function plan() {
  const center = 10 * COLS + 20;
  const tiles: number[] = [];
  for (let dj = -2; dj <= 2; dj++)
    for (let di = -2; di <= 2; di++) tiles.push(center + dj * COLS + di);
  return settlementLayout(
    {
      tile: center,
      tiles,
      cols: COLS,
      rows: 20,
      isLand: () => true,
      stage: 'industrial',
      stageIds: stages,
      rel: 2,
      race: 'human',
      seed: 99,
      planetId: 1,
    },
    rules.surface.settlement,
  );
}

describe('luces de noche', () => {
  it('con gente a la vista, solo las casas con alguien dentro', () => {
    const p = plan();
    expect(litBuildings(p, new Set([2, 0]), 1)).toEqual([0, 2]);
    expect(litBuildings(p, new Set(), 1)).toEqual([]);
    expect(litBuildings(p, new Set([999]), 1)).toEqual([]);
  });

  it('sin gente, una parte de las casas (share), siempre las mismas', () => {
    const p = plan();
    const houses = p.buildings.filter((b) => b.def.use === 'house').length;
    expect(houses).toBeGreaterThan(3);
    const share = rules.surface.people.lights.share;
    const some = litBuildings(p, null, share);
    expect(some).toEqual(litBuildings(p, null, share));
    expect(some.length).toBeGreaterThan(0);
    expect(some.length).toBeLessThan(houses + 1);
    for (const n of some) expect(p.buildings[n]!.def.use).toBe('house');
    expect(litBuildings(p, null, 0)).toEqual([]);
    expect(litBuildings(p, null, 1).length).toBe(houses);
  });

  it('son luces sobre la noche y están registradas', () => {
    expect(townLights.glow).toBe(true);
    expect(townLights.layer).toBe('over');
    expect(SURFACE_ENTITIES).toContain(townLights);
  });
});

/** Pasto con una ciudad industrial en (20, 10). */
function scene(): SurfaceScene {
  const n = COLS * 20;
  const B = SURFACE.biomes.findIndex((b) => b.id === 'grass');
  const map: SurfaceMap = {
    cols: COLS,
    rows: 20,
    banded: false,
    rel: new Float32Array(n).fill(0.1),
    biome: new Uint8Array(n).fill(B),
    seaCount: 0,
    type: 'rocky',
    tempK: 288,
    water: 0.3,
  };
  const layer: LifeLayer = {
    microbes: new Uint8Array(n),
    growth: new Int16Array(n).fill(-1),
    cities: [{ tile: 10 * COLS + 20, civId: 1, capital: true }],
    owner: new Int32Array(n),
  };
  const civ: SceneCiv = {
    color: '#ff0000',
    look: STAGE_LOOKS.industrial ?? null,
    rel: 2,
    race: 'human',
  };
  const civs = new Map([[1, civ]]);
  const decor = surfaceDecor(map, layer, () => civ, 1, 1, rules.surface.life, true);
  return {
    key: 'lights',
    map,
    layer,
    colors: sceneColors(map, layer, civs, false, decor),
    civs,
    fallout: false,
    decor,
    microbeTiles: [],
  };
}

/** Dibuja las luces con la ciudad en el centro y apunta los colores pintados a plena luz. */
function paint(night: boolean, lit?: ReadonlySet<number>): string[] {
  const s = scene();
  const cell = rules.surface.lod.layers.towns * 2;
  const viewW = 400;
  const scroll = 20.5 - viewW / 2 / cell;
  const top = 128 - 10.5 * cell;
  const towns = townsEnv({
    scene: s,
    rules,
    top,
    cell,
    scroll,
    viewW,
    dayClock: 0,
    clock: 0,
    seed: 1,
    planetId: 1,
    painting: false,
    tiled: false,
    fx: new SurfaceFx(),
  })!;
  if (lit) towns.lit = () => lit;
  const out: string[] = [];
  const ctx = {
    globalAlpha: 1,
    fillStyle: '',
    fillRect() {
      if (this.globalAlpha === towns.alpha) out.push(String(this.fillStyle));
    },
  };
  const env = {
    ctx: ctx as unknown as PixelCtx,
    tiled: false,
    scene: s,
    frame: { x: 0, y: top, cw: cell, ch: cell, scroll, width: viewW },
    time: 0,
    isNight: () => night,
    unit: 1,
    at() {},
    shimmerShare: 0,
    towns,
  } as DrawEnv;
  townLights.draw!(env);
  return out;
}

describe('luces de noche en pantalla', () => {
  it('de noche se ven las ventanas del color de luz de la civilización; de día, ninguna', () => {
    const light = STAGE_LOOKS.industrial!.light;
    const on = paint(true);
    expect(on.length).toBeGreaterThan(0);
    for (const c of on) expect(c).toBe(light);
    expect(paint(false)).toEqual([]);
  });

  it('con gente a la vista, una ventana por casa con alguien dentro', () => {
    expect(paint(true, new Set([0]))).toHaveLength(1);
    expect(paint(true, new Set())).toHaveLength(0);
  });
});
