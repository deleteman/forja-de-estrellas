// El plano de los pueblos en pantalla (fase 11, hito 2; render/surface/buildings.ts): solo desde la
// capa `towns` de rules.surface.lod; los humanos con sus sprites a color sin teñir, las demás razas
// con Kenney teñido; sin sprites ni tiles (Canvas en Node), bloques; y lo destruido deja escombros.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import { rules } from '../src/rules/config';
import { SURFACE, type SurfaceMap } from '../src/rules/surface';
import { surfaceDecor } from '../src/rules/surfaceDecor';
import { LIFE_LOOK, STAGE_LOOKS, type LifeLayer } from '../src/rules/surfaceLife';
import { KIND } from '../src/rules/settlementGround';
import {
  TOWN_PROPS_DIR,
  depthOrder,
  floorRuns,
  planOf,
  townPropPath,
  townsIn,
} from '../src/render/surface/buildings';
import { BUILDINGS } from '../src/rules/settlementLayout';
import { raceOf } from '../src/rules/races';
import { spriteUrl } from '../src/render/spriteUrls';
import { stageGround } from '../src/render/surface/townFloor';
import { chunkTowns } from '../src/render/pixi/surface/detailTowns';
import { SurfaceFx } from '../src/render/surfaceFx';
import { lodAlpha } from '../src/render/surfaceLod';
import { paintSurfaceOverlay, townsEnv, type OverlayDraw } from '../src/render/surfaceOverlay';
import { sceneColors, type SceneCiv, type SurfaceScene } from '../src/render/surfaceScene';
import type { Planet } from '../src/sim/planets';
import { RecordingPainter } from './helpers/recordingPainter';

const B = (id: string) => SURFACE.biomes.findIndex((b) => b.id === id);
const COLS = 40;
const ROWS = 20;
const at = (i: number, j: number) => j * COLS + i;
const TOWNS = rules.surface.lod.layers.towns;

/** Pasto con una ciudad en (20, 10). */
function scene(
  stageId: string,
  rel: number,
  race = 'human',
  withCity = true,
  tile = at(20, 10),
): SurfaceScene {
  const n = COLS * ROWS;
  const map: SurfaceMap = {
    cols: COLS,
    rows: ROWS,
    banded: false,
    rel: new Float32Array(n).fill(0.1),
    biome: new Uint8Array(n).fill(B('grass')),
    seaCount: 0,
    type: 'rocky',
    tempK: 288,
    water: 0.3,
  };
  const layer: LifeLayer = {
    microbes: new Uint8Array(n),
    growth: new Int16Array(n).fill(-1),
    cities: withCity ? [{ tile, civId: 1, capital: true }] : [],
    owner: new Int32Array(n),
  };
  const civ: SceneCiv = { color: '#ff0000', look: STAGE_LOOKS[stageId] ?? null, rel, race };
  const civs = new Map([[1, civ]]);
  const decor = surfaceDecor(map, layer, () => civ, 1, 1, rules.surface.life, true);
  return {
    key: `${stageId}${withCity}`,
    map,
    layer,
    colors: sceneColors(map, layer, civs, false, decor),
    civs,
    fallout: false,
    decor,
    microbeTiles: [],
  };
}

/** Con la ciudad en el centro de la pantalla. */
function draw(s: SurfaceScene, cell: number, fx = new SurfaceFx()): OverlayDraw {
  const viewW = 400;
  return {
    scene: s,
    rules,
    top: 128 - 10.5 * cell,
    cell,
    scroll: 20.5 - viewW / 2 / cell,
    viewW,
    dayClock: 0,
    clock: 0,
    seed: 1,
    planetId: 1,
    painting: false,
    tiled: false,
    fx,
  };
}

const painter = (sprites = true, tiles = true) => {
  const p = new RecordingPainter();
  p.withSprites = sprites;
  p.withTiles = tiles;
  return p;
};

describe('los objetos del pueblo con su PNG', () => {
  const { PNG } = createRequire(import.meta.url)('pngjs') as {
    PNG: { sync: { read(b: Buffer): { width: number; height: number; data: Buffer } } };
  };

  it('cada objeto de buildings.json `props` tiene su PNG, y es el mismo dibujo que su `pixels`', () => {
    for (const prop of BUILDINGS.props ?? []) {
      const path = townPropPath(prop.id);
      expect(spriteUrl(path), path).not.toBeNull();
      const im = PNG.sync.read(readFileSync(new URL(`../${path}`, import.meta.url)));
      expect([im.width, im.height], prop.id).toEqual([prop.pixels[0]!.length, prop.pixels.length]);
      prop.pixels.forEach((row, y) => {
        for (let x = 0; x < row.length; x++) {
          const i = (y * im.width + x) * 4;
          const hex = prop.colors[row[x]!];
          if (!hex) {
            expect(im.data[i + 3], `${prop.id} (${x}, ${y})`).toBe(0);
            continue;
          }
          const got = [0, 1, 2].map((c) => im.data[i + c]!.toString(16).padStart(2, '0')).join('');
          expect(`#${got}`, `${prop.id} (${x}, ${y})`).toBe(hex.toLowerCase());
        }
      });
    }
  });
});

describe('el plano de los pueblos en pantalla', () => {
  it('por debajo de la capa towns no se dibuja ningún edificio', () => {
    const cell = TOWNS / rules.surface.lod.fade - 0.5;
    expect(lodAlpha('towns', cell, rules.surface.lod)).toBe(0);
    const p = painter();
    paintSurfaceOverlay(p, draw(scene('metals', 1), cell));
    expect(p.sprites).toHaveLength(0);
    expect(townsEnv(draw(scene('metals', 1), cell))).toBeNull();
  });

  it('desde la capa towns, los humanos con sus sprites a color, enteros y del tamaño de la regla', () => {
    const s = scene('metals', 1);
    const p = painter();
    paintSurfaceOverlay(p, draw(s, TOWNS * 2));
    const plan = planOf(s, 0, townsEnv(draw(s, TOWNS * 2))!)!;
    const art = p.sprites.filter((x) => x.path.startsWith('art/edificios/'));
    expect(art.length).toBe(plan.buildings.length);
    expect(art.every((x) => x.path.startsWith('art/edificios/humanos/'))).toBe(true);
    const props = p.sprites.filter((x) => x.path.startsWith(TOWN_PROPS_DIR));
    expect(props.map((x) => x.path).sort()).toEqual(
      plan.props.map((x) => townPropPath(x.prop.id)).sort(),
    );
    expect(p.sprites.every((x) => x.alpha === 1)).toBe(true);
    const scale = (TOWNS * 2) / rules.surface.settlement.spritePxPerTile;
    const town = p.sprites.filter((x) => !x.path.startsWith('art/personajes/'));
    expect(town.every((x) => x.scale === scale)).toBe(true);
    // La gente, a la altura de su raza (humanos 0,75-1 en races.json).
    const [lo, hi] = raceOf('human').look.height;
    for (const x of p.sprites.filter((y) => y.path.startsWith('art/personajes/'))) {
      expect(x.scale).toBeGreaterThanOrEqual(scale * lo - 1e-9);
      expect(x.scale).toBeLessThanOrEqual(scale * hi + 1e-9);
    }
  });

  it('mientras se funde, los edificios salen con el alfa de la capa', () => {
    const cell = (TOWNS + TOWNS / rules.surface.lod.fade) / 2;
    const a = lodAlpha('towns', cell, rules.surface.lod);
    const p = painter();
    paintSurfaceOverlay(p, draw(scene('metals', 1), cell));
    expect(p.sprites.length).toBeGreaterThan(0);
    expect(p.sprites.every((x) => Math.abs(x.alpha - a) < 1e-9)).toBe(true);
  });

  it('los de atrás se dibujan antes que los de delante', () => {
    const s = scene('metals', 1);
    const p = painter();
    paintSurfaceOverlay(p, draw(s, TOWNS * 2));
    const bottoms = p.sprites.map((x) => x.bottom);
    expect([...bottoms].sort((a, b) => a - b)).toEqual(bottoms);
    const plan = planOf(s, 0, townsEnv(draw(s, TOWNS * 2))!)!;
    expect(depthOrder(plan)).toHaveLength(plan.buildings.length + plan.props.length);
  });

  it('una etapa sin edificios propios de su raza usa Kenney teñido', () => {
    const p = painter();
    paintSurfaceOverlay(p, draw(scene('space', 5, 'reptilian'), TOWNS * 2));
    expect(p.sprites.filter((x) => x.path.startsWith('art/edificios/'))).toHaveLength(0);
    expect(p.tiles.length).toBeGreaterThan(0);
  });

  it('de cerca, la imagen de detalle a su escala; antes, la pequeña', () => {
    const { detailFromCell, detailFactor, spritePxPerTile } = rules.surface.settlement;
    const near = painter();
    const cell = Math.max(detailFromCell, TOWNS);
    paintSurfaceOverlay(near, draw(scene('metals', 1), cell));
    const nearArt = near.sprites.filter((x) => x.path.startsWith('art/edificios/'));
    expect(nearArt.length).toBeGreaterThan(0);
    expect(nearArt.every((x) => x.path.includes('-detalle/'))).toBe(true);
    expect(nearArt[0]!.scale).toBeCloseTo(cell / spritePxPerTile / detailFactor);
    const far = painter();
    paintSurfaceOverlay(far, draw(scene('metals', 1), detailFromCell - 1));
    expect(far.sprites.every((x) => !x.path.includes('-detalle/'))).toBe(true);
  });

  it('sin sprites ni tiles (Canvas aún cargando) quedan bloques del color de la civilización', () => {
    const p = painter(false, false);
    paintSurfaceOverlay(p, draw(scene('metals', 1), TOWNS * 2));
    expect(p.rects.some((r) => r.color === '#ff0000')).toBe(true);
  });

  it('de cerca, el icono de la ciudad de lejos no se dibuja encima del plano', () => {
    const near = painter(false, false);
    paintSurfaceOverlay(near, draw(scene('tribes', 0), TOWNS * 2));
    const far = painter(false, false);
    paintSurfaceOverlay(far, draw(scene('tribes', 0), TOWNS / 2));
    const shadow = (p: RecordingPainter) => p.rects.filter((r) => r.color === '#10121e').length;
    expect(shadow(far)).toBeGreaterThan(0);
    expect(shadow(near)).toBe(0);
  });

  it('lo destruido deja escombros donde estaban sus edificios, que se apagan', () => {
    const before = scene('metals', 1);
    const after = scene('metals', 1, 'human', false);
    const fx = new SurfaceFx();
    const planet = { id: 1, history: [], bombardment: 'off' } as unknown as Planet;
    fx.observe(planet, before, 0);
    fx.observe(planet, after, 1);
    expect(fx.rubbleNow(1)).toHaveLength(1);
    const p = painter(true, true);
    paintSurfaceOverlay(p, draw(after, TOWNS * 2, fx));
    expect(p.sprites).toHaveLength(0);
    const plan = planOf(before, 0, townsEnv(draw(before, TOWNS * 2))!)!;
    const ruins = p.tiles.filter((t) => t.name.startsWith('ruin'));
    expect(ruins).toHaveLength(plan.buildings.length);
    expect(fx.rubbleNow(1)[0]!.t).toBeLessThan(fx.rubbleNow(30)[0]!.t);
  });
});

describe('el suelo de los pueblos: liso de lejos, horneado a 48 px de cerca', () => {
  const groundRects = (p: RecordingPainter, stage: string) => {
    const mids = new Set(
      [
        stageGround(
          stage,
          rules.life.stages.map((x) => x.id),
        ),
      ].flatMap((g) => [g.ground.colors[1], g.path.colors[1], g.plaza.colors[1]]),
    );
    return p.rects.filter((r) => mids.has(r.color));
  };

  it('sin el horneado debajo (Canvas, de lejos), el suelo liso con el tono medio de cada suelo', () => {
    const s = scene('metals', 1);
    const p = painter();
    paintSurfaceOverlay(p, draw(s, TOWNS * 2));
    const rects = groundRects(p, 'metals');
    expect(rects.length).toBeGreaterThan(0);
    expect(rects.every((r) => r.alpha === 1)).toBe(true);
    const plan = planOf(s, 0, townsEnv(draw(s, TOWNS * 2))!)!;
    // Un tramo por fila de subceldas seguidas del mismo suelo, no uno por subcelda.
    const g = plan.ground!;
    const ground = g.kind.filter((k) => k !== KIND.nature && k !== KIND.out).length;
    expect(
      floorRuns(
        plan,
        rules.life.stages.map((x) => x.id),
      ).length,
    ).toBeLessThan(ground / 2);
  });

  it('con el horneado entero debajo no se pinta el liso; mientras se funde, lo que falta', () => {
    const s = scene('metals', 1);
    const full = painter();
    paintSurfaceOverlay(full, { ...draw(s, TOWNS * 2), townBaked: 1 });
    expect(groundRects(full, 'metals')).toHaveLength(0);
    // Los edificios siguen encima, enteros.
    expect(full.sprites.length).toBeGreaterThan(0);
    const half = painter();
    paintSurfaceOverlay(half, { ...draw(s, TOWNS * 2), townBaked: 0.25 });
    const rects = groundRects(half, 'metals');
    expect(rects.length).toBeGreaterThan(0);
    expect(rects.every((r) => Math.abs(r.alpha - 0.75) < 1e-9)).toBe(true);
  });

  it('la llama de la fogata sigue encima del suelo horneado', () => {
    const p = painter();
    paintSurfaceOverlay(p, { ...draw(scene('tribes', 0), TOWNS * 2), townBaked: 1 });
    const flames = new Set([LIFE_LOOK.volcanoLava, LIFE_LOOK.volcanoGlow, LIFE_LOOK.flag]);
    expect(p.rects.some((r) => flames.has(r.color))).toBe(true);
  });

  it('cada trozo del horneado sabe qué pueblos le caen y qué casillas son suyas', () => {
    const s = scene('metals', 1);
    const env = townsEnv(draw(s, TOWNS * 2))!;
    const size = rules.surface.lod.detail.chunk;
    const across = Math.ceil(COLS / size);
    const own = Math.floor(10 / size) * across + Math.floor(20 / size);
    const ct = chunkTowns(s, env, own, size);
    expect(ct.towns).toHaveLength(1);
    expect(ct.cells.has(at(20, 10))).toBe(true);
    expect(ct.sig).not.toBe(0);
    // Un trozo lejos no tiene ninguno.
    expect(chunkTowns(s, env, 0, size).towns).toHaveLength(0);
    // Otra etapa, otra firma (se rehornea).
    const other = chunkTowns(scene('electronic', 3), env, own, size);
    expect(other.sig).not.toBe(ct.sig);
  });

  it('un pueblo junto al borde del mapa cae también en el trozo del otro lado', () => {
    const s = scene('metals', 1, 'human', true, at(1, 10));
    const env = townsEnv(draw(s, TOWNS * 2))!;
    const size = rules.surface.lod.detail.chunk;
    const last = townsIn(s, env, COLS - size, 8, size, size);
    expect(last).toHaveLength(1);
    expect(last[0]!.di).toBe(size + 1);
    const t = scene('metals', 1, 'human', true, at(COLS - 2, 10));
    const first = townsIn(t, env, 0, 8, size, size);
    expect(first).toHaveLength(1);
    expect(first[0]!.di).toBe(-2);
  });
});

describe('lo que crece con la casilla no tapa el plano', () => {
  it('la nave que despega mide como un edificio, no como la casilla', () => {
    const cell = 64;
    const p = painter(false, false);
    // El color de la civilización es el de la nave; los bloques de los edificios lo usan también,
    // así que se mira lo que no son bloques: rects de 1 de ancho de nave (cell / 16).
    paintSurfaceOverlay(p, { ...draw(scene('space', 5), cell), clock: 0, dayClock: 0.1 });
    const huge = p.rects.filter(
      (r) => r.color === '#ff0000' && r.w === cell / 4 && r.h === cell / 2,
    );
    expect(huge).toHaveLength(0);
  });
});
