// Superficie de una luna (fase 10, anexo 1 § 2): la misma tubería que la de un planeta con un mapa
// de 96 × 48. La helada es hielo con grietas (que brillan si hay vida debajo), la rocosa un campo
// de cráteres sin mar y la volcánica azufre con lava. Hundir hasta el agua abre el hielo: se ve el
// océano y, sin aire, la vida de las grietas de alrededor muere.
import { describe, expect, it } from 'vitest';
import { rules } from '../src/rules/config';
import { stageIndex } from '../src/rules/life';
import { hasAir, liveCracks, nearOpenWater } from '../src/rules/moonGlow';
import { MOONS } from '../src/rules/moons';
import { MOON_SURFACES, moonSurfaceStyle } from '../src/rules/moonSurfaces/registry';
import {
  SURFACE,
  biomeIndex,
  generateSurface,
  type SurfaceInput,
  type SurfaceMap,
} from '../src/rules/surface';
import { bubbles, drawIceGlow } from '../src/render/moonGlow';
import { PALETTE } from '../src/render/pixi/assets/Palette';
import { TILESET } from '../src/render/pixi/assets/Tileset';
import { tileLooks } from '../src/render/pixi/surface/tileLooks';
import { startZoom } from '../src/render/surfaceLayout';
import { paintSurfaceOverlay } from '../src/render/surfaceOverlay';
import { sceneOf } from '../src/render/surfaceScene';
import type { Body } from '../src/sim/bodies';
import { startLife } from '../src/sim/lifeState';
import { moonBody, updateMoons } from '../src/sim/moons';
import { formPlanets, type Planet } from '../src/sim/planets';
import { surfaceInputOf, surfaceLifeInput } from '../src/sim/surface';
import { paintSurface } from '../src/sim/surfaceEdit';
import { addStar, createWorld, drainEvents, type World } from '../src/sim/world';
import { RecordingPainter } from './helpers/recordingPainter';

const S = rules.surface;
const ids = (map: SurfaceMap) => new Set([...map.biome].map((b) => SURFACE.biomes[b]!.id));

function input(type: string, over: Partial<SurfaceInput> = {}): SurfaceInput {
  return {
    seed: 7,
    planetId: 3,
    type,
    cls: 'rocky',
    tempK: 110,
    water: 0.5,
    cols: MOONS.surface.cols,
    rows: MOONS.surface.rows,
    ...over,
  };
}

/** Un gigante frío con una luna de marea alta (con océano bajo el hielo si `ocean`). */
function iceMoon(ocean = true, gases = 0.05): { world: World; star: Body; moon: Planet } {
  const world = createWorld(rules, 4);
  const comp = new Array(11).fill(0);
  comp[0] = 70;
  comp[1] = 24;
  comp[3] = 3;
  comp[4] = 3;
  const star = addStar(world, { mass: 1, x: 40, y: 30, composition: comp }, rules);
  const host = formPlanets(world, rules, star, 1)[0]!;
  world.moons = [];
  host.cls = 'giant';
  host.distance = 30;
  const moon = moonBody(
    host,
    {
      orbit: 3,
      angle: 0,
      tide: 'high',
      ocean,
      mass: 0.01,
      bars: { iron: 0.05, rock: 0.4, water: 0.5, gases, carbon: 0 },
    },
    world.nextMoonId++,
    world.year,
  );
  moon.elements = [...rules.life.chnops];
  world.moons.push(moon);
  updateMoons(world, rules);
  drainEvents(world);
  return { world, star, moon };
}

/** Le pone vida que ya brilla (Vida compleja) bajo el hielo. */
function glowing(world: World, star: Body, moon: Planet): void {
  startLife(world, moon, star);
  moon.life!.stage = stageIndex(MOONS.underIce.glowStage, rules);
  drainEvents(world);
}

/** Hunde una casilla hasta el agua (dos pasadas: llano → costa). */
function sinkToWater(world: World, moon: Planet, k: number): void {
  for (let i = 0; i < 4; i++) {
    const map = sceneOf(world, rules, moon)!.map;
    if (map.rel[k]! < 0) return;
    paintSurface(world, rules, moon, 'sink', [k]);
  }
}

describe('el mapa de una luna', () => {
  it('mide 96 × 48 (también la templada); un planeta sigue con el suyo', () => {
    expect([MOONS.surface.cols, MOONS.surface.rows]).toEqual([96, 48]);
    const { world, star, moon } = iceMoon();
    const inp = surfaceInputOf(world, rules, moon, star);
    expect([inp.cols, inp.rows]).toEqual([96, 48]);
    const map = sceneOf(world, rules, moon)!.map;
    expect([map.cols, map.rows]).toEqual([96, 48]);
    expect(map.rel.length).toBe(96 * 48);
    const temperate = generateSurface(input('temperate_moon', { tempK: 288, water: 0.2 }), S);
    expect([temperate.cols, temperate.rows]).toEqual([96, 48]);
    expect(temperate.seaCount).toBeGreaterThan(0);
    const planet = generateSurface(input('rocky', { cols: undefined, rows: undefined }), S);
    expect([planet.cols, planet.rows]).toEqual([S.cols, S.rows]);
  });

  it('cada tipo de luna seca tiene su estilo registrado; la templada usa la de un planeta', () => {
    for (const style of Object.values(MOONS.surface.styles))
      expect(MOON_SURFACES[style]).toBeDefined();
    expect(moonSurfaceStyle('icy_moon')?.ice).toBe(true);
    expect(moonSurfaceStyle('temperate_moon')).toBeNull();
    expect(moonSurfaceStyle('rocky')).toBeNull();
  });

  it('la helada es hielo con grietas, sin mar, aunque tenga agua', () => {
    for (const type of ['icy_moon', 'under_ice_ocean']) {
      const map = generateSurface(input(type), S);
      expect(map.seaCount).toBe(0);
      expect(ids(map)).toEqual(new Set(['moon_ice', 'ice_crack']));
      const cracks = [...map.biome].filter((b) => b === biomeIndex('ice_crack')).length;
      expect(cracks).toBeGreaterThan(50);
    }
  });

  it('la rocosa es un campo de cráteres con borde, sin mar; la volcánica, azufre con lava', () => {
    for (const type of ['rocky_moon', 'big_moon']) {
      const map = generateSurface(input(type, { tempK: 250, water: 0.1 }), S);
      expect(map.seaCount).toBe(0);
      expect(ids(map)).toEqual(new Set(['regolith', 'moon_crater', 'crater_rim']));
    }
    const io = generateSurface(input('volcanic_moon', { tempK: 130, water: 0 }), S);
    expect(io.seaCount).toBe(0);
    expect(ids(io)).toEqual(new Set(['sulfur', 'lava']));
  });

  it('sale siempre igual con la misma semilla y cambia con otra luna', () => {
    const a = generateSurface(input('rocky_moon'), S);
    const b = generateSurface(input('rocky_moon'), S);
    const c = generateSurface(input('rocky_moon', { planetId: 4 }), S);
    expect([...a.biome]).toEqual([...b.biome]);
    expect([...a.biome]).not.toEqual([...c.biome]);
  });

  it('las alturas van del llano a `relief` por encima, con algo de montaña', () => {
    const map = generateSurface(input('icy_moon'), S);
    const rel = [...map.rel];
    expect(Math.min(...rel)).toBeCloseTo(S.raiseHeight);
    expect(Math.max(...rel)).toBeCloseTo(S.raiseHeight + MOONS.surface.relief);
    const mountains = rel.filter((r) => r >= S.levels.mountainFrom).length;
    expect(mountains / rel.length).toBeLessThan(0.3);
  });
});

describe('Hundir hasta el agua abre el hielo', () => {
  it('con océano: agua abierta, se ve el océano, historia y ice_opened; el agua no cambia', () => {
    const { world, moon } = iceMoon();
    expect(moon.type).toBe('under_ice_ocean');
    const water = moon.bars.water;
    sinkToWater(world, moon, 1000);
    const map = sceneOf(world, rules, moon)!.map;
    expect(map.rel[1000]!).toBeLessThan(0);
    expect(SURFACE.biomes[map.biome[1000]!]!.id).toBe('open_water');
    expect(moon.bars.water).toBeCloseTo(water, 9);
    expect(moon.type).toBe('under_ice_ocean');
    expect(moon.moon?.oceanFound).toBe(true);
    const events = drainEvents(world);
    const opened = events.find((e) => e.type === 'ice_opened');
    expect(opened).toMatchObject({ id: moon.id, ocean: true, killed: false });
    expect(events.find((e) => e.type === 'moon_ocean_found')).toMatchObject({ by: 'opened' });
    expect(moon.history.some((h) => h.kind === 'ice_opened')).toBe(true);
    // Una luna no tiene continentes: Pangea y Archipiélago no salen de aquí.
    const edited = events.find((e) => e.type === 'surface_edited')!;
    expect(edited.islands).toBeUndefined();
    expect(edited.landShare).toBeUndefined();
  });

  it('sin aire, la vida de las grietas de alrededor muere; con aire, sigue brillando', () => {
    for (const gases of [0.05, 0.3]) {
      const { world, star, moon } = iceMoon(true, gases);
      glowing(world, star, moon);
      const before = sceneOf(world, rules, moon)!.glowTiles!;
      expect(before.length).toBeGreaterThan(0);
      // Se abre justo encima de una grieta que brilla.
      const k = before[Math.floor(before.length / 2)]!;
      sinkToWater(world, moon, k);
      const ev = drainEvents(world).find((e) => e.type === 'ice_opened')!;
      expect(ev.killed).toBe(!hasAir(moon.bars.gases));
      const scene = sceneOf(world, rules, moon)!;
      const near = nearOpenWater(scene.map, MOONS.surface.deadReach);
      const glowNear = scene.glowTiles!.filter((t) => near[t]).length;
      if (hasAir(moon.bars.gases)) expect(glowNear).toBeGreaterThan(0);
      else {
        expect(glowNear).toBe(0);
        expect(scene.glowTiles!.length).toBeLessThan(before.length);
        expect(moon.history.find((h) => h.kind === 'ice_opened')?.from).toBe('killed');
      }
    }
  });

  it('sin océano (helada a secas) no se ve océano ni muere nada', () => {
    const { world, moon } = iceMoon(false);
    expect(moon.type).toBe('icy_moon');
    sinkToWater(world, moon, 1000);
    const ev = drainEvents(world);
    expect(ev.find((e) => e.type === 'ice_opened')).toMatchObject({ ocean: false, killed: false });
    expect(ev.some((e) => e.type === 'moon_ocean_found')).toBe(false);
  });

  it('en una rocosa, lo hundido es una hondonada sin agua que se mueva', () => {
    const map = generateSurface(input('rocky_moon', { relief: { 50: 'coast' } }), S);
    expect(map.rel[50]!).toBeLessThan(0);
    expect(SURFACE.biomes[map.biome[50]!]!.id).toBe('pit');
    expect(SURFACE.biomes[map.biome[50]!]!.still).toBe(true);
  });
});

describe('la vida bajo el hielo vista desde la superficie', () => {
  it('no tiñe el suelo de microbios: brilla por las grietas desde la etapa en que brilla', () => {
    const { world, star, moon } = iceMoon();
    startLife(world, moon, star);
    expect(surfaceLifeInput(world, rules, moon).microbes).toBe(0);
    expect(sceneOf(world, rules, moon)!.glowTiles).toBeUndefined();
    moon.life!.stage = stageIndex(MOONS.underIce.glowStage, rules);
    const scene = sceneOf(world, rules, moon)!;
    const cracks = [...scene.map.biome].filter((b) => b === biomeIndex('ice_crack')).length;
    expect(scene.glowTiles!.length).toBe(cracks);
  });

  it('las grietas que brillan se dibujan (con burbujas en algunas), también de noche', () => {
    const { world, star, moon } = iceMoon();
    glowing(world, star, moon);
    const scene = sceneOf(world, rules, moon)!;
    const p = new RecordingPainter();
    const o = {
      scene,
      top: 0,
      cell: 8,
      scroll: 0,
      viewW: 96 * 8,
      clock: 1,
      seed: 1,
      planetId: moon.id,
    };
    expect(drawIceGlow(p, o)).toBe(scene.glowTiles!.length);
    const g = MOONS.surface.glow;
    expect(p.rects.filter((r) => r.color === g.color).length).toBe(scene.glowTiles!.length);
    const withBubble = scene.glowTiles!.filter((k) => bubbles(1, moon.id, k, g.bubbleShare));
    expect(p.rects.filter((r) => r.color === g.bubble).length).toBe(withBubble.length);
    expect(withBubble.length).toBeGreaterThan(0);
    expect(withBubble.length).toBeLessThan(scene.glowTiles!.length * 0.4);
  });

  it('una luna seca no tiene nubes aunque tenga agua; la templada sí', () => {
    const { world, moon } = iceMoon();
    const scene = sceneOf(world, rules, moon)!;
    expect(scene.dryMoon).toBe(true);
    const fx = { drawRuins() {}, drawBlasts() {}, drawNatural() {} };
    const draw = (sc: typeof scene) => {
      const p = new RecordingPainter();
      paintSurfaceOverlay(p, {
        scene: sc,
        rules,
        top: 0,
        cell: 4,
        scroll: 0,
        viewW: 400,
        dayClock: 0,
        clock: 0,
        seed: 1,
        planetId: moon.id,
        painting: false,
        tiled: false,
        fx,
      });
      return p.masks;
    };
    expect(draw(scene)).toEqual([]);
    moon.type = 'temperate_moon';
    moon.bars = { ...moon.bars, water: 0.2 };
    const wet = sceneOf(world, rules, moon)!;
    expect(wet.dryMoon).toBeUndefined();
    const masks = draw(wet);
    expect(masks.length).toBeGreaterThan(0);
    // Las nubes de la templada tienen el tamaño de su mapa.
    expect(masks[0]!.image.w).toBe(96);
    expect(masks[0]!.w).toBe(96 * 4);
  });

  it('liveCracks: con aire brillan todas; sin aire, ninguna a deadReach del agua', () => {
    const map = generateSurface(input('under_ice_ocean', { relief: { 2000: 'coast' } }), S);
    const all = liveCracks(map, true);
    const some = liveCracks(map, false, 40);
    expect(some.length).toBeLessThan(all.length);
    const near = nearOpenWater(map, 40);
    expect(some.every((k) => !near[k])).toBe(true);
  });
});

describe('render', () => {
  it('con tiles, la hondonada no lleva agua animada y el agua abierta sí', () => {
    const { world, moon } = iceMoon();
    sinkToWater(world, moon, 1000);
    const scene = sceneOf(world, rules, moon)!;
    const looks = tileLooks({
      scene,
      seed: world.mapSeed,
      planetId: moon.id,
      tileset: TILESET,
      palette: PALETTE,
      surface: rules.surface,
    });
    expect(looks.water[1000]).toBe(1);
    expect(looks.cols).toBe(96);
    const rocky = generateSurface(input('rocky_moon', { relief: { 50: 'coast' } }), S);
    const pitScene = { ...scene, map: rocky, glowTiles: undefined };
    const pit = tileLooks({
      scene: pitScene,
      seed: 1,
      planetId: 1,
      tileset: TILESET,
      palette: PALETTE,
      surface: rules.surface,
    });
    expect(pit.water[50]).toBe(0);
  });

  it('se entra en una luna con el zoom que la deja del ancho de un planeta', () => {
    const cells = S.zoomCells;
    expect(startZoom(cells, S.cols, S.cols)).toBe(0);
    const z = startZoom(cells, MOONS.surface.cols, S.cols);
    expect(cells[z]! * MOONS.surface.cols).toBeGreaterThanOrEqual(cells[0]! * S.cols);
    expect(z).toBe(1);
  });
});
