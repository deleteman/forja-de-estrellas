// Superficie con tiles (render Pixi, sesión 4b): el aspecto de cada casilla sale de la escena de
// siempre, los caminos siguen a sus vecinos y pintar rehornea solo los trozos tocados.
import { describe, expect, it } from 'vitest';
import { rules } from '../src/rules/config';
import { COMPOSITION_LENGTH } from '../src/rules/groups';
import { SURFACE, brushTiles } from '../src/rules/surface';
import { PALETTE } from '../src/render/pixi/assets/Palette';
import { TILESET } from '../src/render/pixi/assets/Tileset';
import { E, N, S, W } from '../src/render/pixi/surface/Autotile';
import {
  CHUNK,
  changedShare,
  chunkGrid,
  chunkOf,
  chunkTiles,
  dirtyChunks,
} from '../src/render/pixi/surface/chunks';
import {
  roadTile,
  tileHash,
  tileLooks,
  type TileLooks,
} from '../src/render/pixi/surface/tileLooks';
import { sceneOf } from '../src/render/surfaceScene';
import { formPlanets, type Planet } from '../src/sim/planets';
import { paintSurface, withWater } from '../src/sim/surfaceEdit';
import { addStar, createWorld, drainEvents, type World } from '../src/sim/world';

function setup(water = 0.14, seed = 9): { world: World; p: Planet } {
  const world = createWorld(rules, seed);
  const composition = new Array<number>(COMPOSITION_LENGTH).fill(0);
  composition[0] = 70;
  const star = addStar(world, { mass: 1, x: 40, y: 30, composition }, rules);
  const p = formPlanets(world, rules, star, 1)[0]!;
  p.cls = 'rocky';
  p.distance = 1;
  p.heat = 0;
  p.bars = withWater({ iron: 0.1, rock: 0.4, water: 0, gases: 0.2, carbon: 0.02 }, water);
  drainEvents(world);
  return { world, p };
}

/**
 * Un planeta ya asentado: la primera pincelada puede cambiarle el tipo (y con él todos los biomas),
 * así que se da una antes de medir.
 */
function settled(): { world: World; p: Planet } {
  const { world, p } = setup();
  // La última casilla de tierra (abajo, lejos de los trozos que se miden): ahí se asienta el tipo.
  const map = sceneOf(world, rules, p)!.map;
  const lands = [...map.rel.keys()].filter((k) => map.rel[k]! >= 0);
  const far = lands.at(-1)!;
  expect(chunkOf(far, map.cols, map.rows)).toBeGreaterThanOrEqual(12);
  expect(paintSurface(world, rules, p, 'desert', [far]).tiles).toBe(1);
  return { world, p };
}

function looksOf(world: World, p: Planet): TileLooks {
  const scene = sceneOf(world, rules, p)!;
  return tileLooks({
    scene,
    seed: world.mapSeed,
    planetId: p.id,
    tileset: TILESET,
    palette: PALETTE,
    surface: rules.surface,
  });
}

describe('aspecto de cada casilla', () => {
  const { world, p } = setup();
  const scene = sceneOf(world, rules, p)!;
  const looks = looksOf(world, p);
  const { map } = scene;

  it('cubre todo el mapa', () => {
    expect(looks.fill.length).toBe(map.cols * map.rows);
    expect(looks.sig.length).toBe(map.cols * map.rows);
  });

  it('el suelo es el color de la paleta de su bioma, sombreado (sin vida ni tintes)', () => {
    const palette = new Set(PALETTE.values);
    // Un llano sin vecinas más altas al noroeste: su color de la paleta tal cual.
    let checked = 0;
    for (let k = 0; k < map.rel.length && checked < 20; k++) {
      const id = SURFACE.biomes[map.biome[k]!]!.id;
      const def = TILESET.biomes[id]!;
      if (scene.layer.owner[k] || scene.layer.microbes[k] || scene.layer.rivers?.[k]) continue;
      if (looks.fill[k] === PALETTE.color(def.fill)) {
        expect(palette.has(looks.fill[k]!)).toBe(true);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(0);
  });

  it('la tierra junto al mar lleva la pareja del agua (con su espuma) y el mar ninguna', () => {
    const P = TILESET.detail.pairs.length;
    const w = TILESET.detail.pairs.findIndex((x) => x.id === 'water');
    expect(TILESET.detail.pairs[w]!.foam).toBe(true);
    let coast = 0;
    for (let k = 0; k < map.rel.length; k++) {
      const value = looks.detail.pairs[k * P + w]!;
      if (map.rel[k]! >= 0 && value) coast++;
      // Lo que entra del mar (y su espuma) va siempre en la casilla de tierra.
      if (map.rel[k]! < 0) expect(value).toBe(0);
    }
    expect(coast).toBeGreaterThan(0);
  });

  it('los objetos son de la hoja de Kenney y salen igual cada vez (con semilla)', () => {
    expect(looks.props.length).toBeGreaterThan(0);
    for (const name of looks.props) expect(TILESET.names[name], name).toBeDefined();
    expect([...looksOf(world, p).sig]).toEqual([...looks.sig]);
    expect(tileHash(1, 2, 3)).toBe(tileHash(1, 2, 3));
    expect(tileHash(1, 2, 3)).not.toBe(tileHash(1, 2, 4));
  });

  it('el bosque tiene muchos más objetos que el pasto', () => {
    const share = (id: string) => {
      let n = 0;
      let with_ = 0;
      for (let k = 0; k < map.rel.length; k++) {
        const g = scene.layer.growth[k]!;
        const biome = SURFACE.biomes[g >= 0 ? g : map.biome[k]!]!.id;
        if (biome !== id || scene.decor.urban[k] || scene.decor.roads[k] || scene.decor.fields[k])
          continue;
        n++;
        if (looks.prop[k]! >= 0) with_++;
      }
      return n ? with_ / n : null;
    };
    const forest = share('forest');
    const grass = share('grass');
    if (forest !== null && grass !== null) expect(forest).toBeGreaterThan(grass);
  });
});

describe('caminos', () => {
  it('recto, curva o cruce según hacia dónde siguen', () => {
    expect(roadTile(N | S)).toEqual(['road_v', 0]);
    expect(roadTile(E | W)).toEqual(['road_v', 1]);
    expect(roadTile(N)).toEqual(['road_v', 0]);
    expect(roadTile(E)).toEqual(['road_v', 1]);
    expect(roadTile(0)).toEqual(['road_v', 0]);
    expect(roadTile(S | E)).toEqual(['road_corner', 0]);
    expect(roadTile(S | W)).toEqual(['road_corner', 1]);
    expect(roadTile(N | W)).toEqual(['road_corner', 2]);
    expect(roadTile(N | E)).toEqual(['road_corner', 3]);
    expect(roadTile(N | E | S)).toEqual(['road_cross', 0]);
    expect(roadTile(N | E | S | W)).toEqual(['road_cross', 0]);
  });
});

describe('trozos', () => {
  const cols = 192;
  const rows = 96;

  it('el mapa de 192 × 96 son 6 × 3 trozos de 32', () => {
    expect(chunkGrid(cols, rows)).toEqual({ across: 6, down: 3 });
    expect(chunkOf(0, cols, rows)).toBe(0);
    expect(chunkOf(31, cols, rows)).toBe(0);
    expect(chunkOf(32, cols, rows)).toBe(1);
    expect(chunkOf(32 * cols, cols, rows)).toBe(6);
    expect(chunkTiles(7, cols, rows)).toHaveLength(CHUNK * CHUNK);
  });

  it('cuánto ha cambiado: decide si el mapa de antes se funde encima (como en el Canvas)', () => {
    const a = new Uint32Array(100);
    const b = a.slice();
    expect(changedShare(a, b)).toBe(0);
    b[3] = 1;
    b[7] = 1;
    expect(changedShare(a, b)).toBeCloseTo(0.02, 5);
    expect(changedShare(null, b)).toBe(1);
  });

  it('sin horneado anterior, todos; sin cambios, ninguno', () => {
    const sig = new Uint32Array(cols * rows);
    expect(dirtyChunks(null, sig, cols, rows).size).toBe(18);
    expect(dirtyChunks(sig, sig.slice(), cols, rows).size).toBe(0);
  });

  it('pintar una casilla rehornea un trozo', () => {
    const { world, p } = settled();
    const before = looksOf(world, p);
    const scene = sceneOf(world, rules, p)!;
    // Una casilla de tierra en medio de un trozo (lejos de sus bordes).
    let k = -1;
    for (let t = 0; t < scene.map.rel.length; t++) {
      const i = t % cols;
      const j = Math.floor(t / cols);
      if (
        scene.map.rel[t]! >= 0 &&
        i % CHUNK > 4 &&
        i % CHUNK < 27 &&
        j % CHUNK > 4 &&
        j % CHUNK < 27
      ) {
        k = t;
        break;
      }
    }
    expect(k).toBeGreaterThanOrEqual(0);
    paintSurface(world, rules, p, 'desert', [k]);
    const after = looksOf(world, p);
    expect([...dirtyChunks(before.sig, after.sig, cols, rows)]).toEqual([chunkOf(k, cols, rows)]);
  });

  it('pintar en la esquina de cuatro trozos rehornea esos cuatro y no más', () => {
    const { world, p } = settled();
    const before = looksOf(world, p);
    // La esquina entre los trozos 0, 1, 6 y 7: casilla (32, 32) y su alrededor.
    const corner = 32 * cols + 32;
    paintSurface(world, rules, p, 'desert', brushTiles(corner, 1, cols, rows));
    const after = looksOf(world, p);
    const dirty = [...dirtyChunks(before.sig, after.sig, cols, rows)].sort((a, b) => a - b);
    expect(dirty).toEqual([0, 1, 6, 7]);
  });
});
