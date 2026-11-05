// Relieve que importa (fase 5): cuatro niveles (mar profundo, costa, llano, montaña). Subir y
// Hundir mueven un nivel por pasada sin mover el nivel del mar más que al cruzar la costa; las
// montañas frenan a la vida y no admiten ciudades; el mar profundo no tiene peces ni puertos; los
// caminos rodean las cordilleras; el meteorito deja hondonada.
import { describe, expect, it } from 'vitest';
import { AchievementTracker } from '../src/achievements/tracker';
import { rules } from '../src/rules/config';
import { COMPOSITION_LENGTH } from '../src/rules/groups';
import { stageIndex } from '../src/rules/life';
import {
  SURFACE,
  levelHeight,
  nextLevel,
  tileLevel,
  type SurfaceMap,
  type SurfaceLevel,
} from '../src/rules/surface';
import { roadPath, surfaceDecor } from '../src/rules/surfaceDecor';
import { lifeLayer } from '../src/rules/surfaceLife';
import { deserialize, serialize } from '../src/save/serialize';
import type { Body } from '../src/sim/bodies';
import { createCiv } from '../src/sim/civ';
import { startLife } from '../src/sim/life';
import { formPlanets, type Planet } from '../src/sim/planets';
import { planetSurface, surfaceLifeInput } from '../src/sim/surface';
import { strikeSurface } from '../src/sim/surfaceDisasters';
import { paintSurface, withWater } from '../src/sim/surfaceEdit';
import { addStar, createWorld, drainEvents, type World } from '../src/sim/world';

const s = rules.surface;
const ALL = [1, 6, 7, 8, 13, 14, 15, 16, 22, 26, 29, 47, 50, 57, 78, 79, 92];

function setup(seed = 9): { world: World; star: Body; p: Planet } {
  const world = createWorld(rules, seed);
  const c = new Array<number>(COMPOSITION_LENGTH).fill(0);
  c[0] = 70;
  const star = addStar(world, { mass: 1, x: 40, y: 30, composition: c }, rules);
  const p = formPlanets(world, rules, star, 1)[0]!;
  p.cls = 'rocky';
  p.type = 'ocean';
  p.distance = 1;
  p.heat = 0;
  p.bars = withWater({ iron: 0.1, rock: 0.4, water: 0, gases: 0.2, carbon: 0.02 }, 0.12);
  p.elements = [...ALL];
  drainEvents(world);
  return { world, star, p };
}

const level = (map: SurfaceMap, k: number) => tileLevel(map.rel[k]!, s);
const tilesAt = (map: SurfaceMap, l: SurfaceLevel) =>
  [...map.rel.keys()].filter((k) => level(map, k) === l);

describe('niveles (reglas puras)', () => {
  it('cuatro niveles por altura, y la altura de cada uno cae en su nivel', () => {
    for (const l of ['deep', 'coast', 'plain', 'mountain'] as const) {
      expect(tileLevel(levelHeight(l, s), s)).toBe(l);
    }
    expect(nextLevel('plain', 1)).toBe('mountain');
    expect(nextLevel('mountain', 1)).toBeNull();
    expect(nextLevel('coast', -1)).toBe('deep');
    expect(nextLevel('deep', -1)).toBeNull();
  });

  it('los niveles coinciden con los biomas de mar profundo y montaña de surface.json', () => {
    const deep = SURFACE.biomes.find((b) => b.id === 'deep_sea')!;
    const mountain = SURFACE.biomes.find((b) => b.id === 'mountain')!;
    expect(deep.maxHeight).toBe(s.levels.deepBelow);
    expect(mountain.minHeight).toBe(s.levels.mountainFrom);
  });
});

describe('pinceles por niveles', () => {
  it('subir el llano lo vuelve montaña y hundir la costa la vuelve fosa: el mar no cambia', () => {
    const { world, star, p } = setup();
    const before = planetSurface(world, rules, p, star);
    const water = p.bars.water;
    const plain = tilesAt(before, 'plain').slice(0, 20);
    const coast = tilesAt(before, 'coast').slice(0, 20);
    paintSurface(world, rules, p, 'raise', plain);
    paintSurface(world, rules, p, 'sink', coast);
    const after = planetSurface(world, rules, p, star);
    for (const k of plain) expect(level(after, k)).toBe('mountain');
    for (const k of coast) expect(level(after, k)).toBe('deep');
    expect(after.seaCount).toBe(before.seaCount);
    expect(p.bars.water).toBeCloseTo(water, 9);
  });

  it('dos pasadas sobre la costa la suben a llano y luego a montaña', () => {
    const { world, star, p } = setup();
    const before = planetSurface(world, rules, p, star);
    const coast = tilesAt(before, 'coast').slice(0, 10);
    paintSurface(world, rules, p, 'raise', coast);
    const once = planetSurface(world, rules, p, star);
    for (const k of coast) expect(level(once, k)).toBe('plain');
    expect(once.seaCount).toBe(before.seaCount - coast.length);
    paintSurface(world, rules, p, 'raise', coast);
    const twice = planetSurface(world, rules, p, star);
    for (const k of coast) expect(level(twice, k)).toBe('mountain');
    // La segunda pasada no mueve el mar.
    expect(twice.seaCount).toBe(once.seaCount);
  });

  it('pintar un bosque no aplana una montaña; hundir un volcán lo quita', () => {
    const { world, star, p } = setup();
    const map = planetSurface(world, rules, p, star);
    const [a, b] = tilesAt(map, 'plain');
    paintSurface(world, rules, p, 'raise', [a!]);
    paintSurface(world, rules, p, 'forest', [a!]);
    const forest = planetSurface(world, rules, p, star);
    expect(level(forest, a!)).toBe('mountain');
    expect(SURFACE.biomes[forest.biome[a!]!]!.id).toBe('forest');
    paintSurface(world, rules, p, 'volcano', [b!]);
    expect(level(planetSurface(world, rules, p, star), b!)).toBe('mountain');
    paintSurface(world, rules, p, 'sink', [b!]);
    const sunk = planetSurface(world, rules, p, star);
    expect(level(sunk, b!)).toBe('plain');
    expect(p.surface?.[b!]).toBeUndefined();
  });

  it('el relieve sobrevive a guardar y cargar', () => {
    const { world, star, p } = setup();
    const map = planetSurface(world, rules, p, star);
    paintSurface(world, rules, p, 'raise', tilesAt(map, 'plain').slice(0, 12));
    const painted = planetSurface(world, rules, p, star);
    const tracker = new AchievementTracker([], { count: () => 0, state: () => 0 }).toState();
    const loaded = deserialize(serialize(world, tracker, 0), rules)!;
    const lp = loaded.world.planets.find((x) => x.id === p.id)!;
    const ls = loaded.world.bodies.find((x) => x.id === star.id)!;
    expect(planetSurface(loaded.world, rules, lp, ls)).toEqual(painted);
  });
});

describe('la vida nota el relieve', () => {
  it('una cordillera entre el origen y la llanura retrasa la llegada de la vida', () => {
    // Un mapa de llano todo pasto posible; la vida empieza en la columna 40.
    const plainMap = (ridge: boolean): SurfaceMap => {
      const n = s.cols * s.rows;
      const rel = new Float32Array(n).fill(levelHeight('plain', s));
      const rock = SURFACE.biomes.findIndex((b) => b.id === 'rock');
      const mountain = SURFACE.biomes.findIndex((b) => b.id === 'mountain');
      const biome = new Uint8Array(n).fill(rock);
      for (let k = 0; k < n; k++) {
        const i = k % s.cols;
        if (ridge && i >= 50 && i < 54) {
          rel[k] = levelHeight('mountain', s);
          biome[k] = mountain;
        }
      }
      return {
        cols: s.cols,
        rows: s.rows,
        banded: false,
        rel,
        biome,
        seaCount: 0,
        type: 'rocky',
        tempK: 288,
        water: 0.1,
      };
    };
    const origin = Math.floor(s.rows / 2) * s.cols + 40;
    const behind = (k: number) => k % s.cols >= 54 && k % s.cols < 70;
    const grownBehind = (ridge: boolean) => {
      const map = plainMap(ridge);
      const input = { seed: 1, planetId: 1, microbes: 0, complex: 0.08, peoples: [], origin };
      const layer = lifeLayer(map, input, s);
      return [...layer.growth.keys()].filter((k) => behind(k) && layer.growth[k]! >= 0).length;
    };
    const open = grownBehind(false);
    expect(open).toBeGreaterThan(50);
    expect(grownBehind(true)).toBeLessThan(open / 2);
  });

  it('ninguna ciudad nace en la montaña si hay llano', () => {
    const { world, star, p } = setup();
    startLife(world, p, star);
    const civ = createCiv(world, rules, p, star)!;
    civ.stage = stageIndex('electronic', rules);
    p.life!.stage = civ.stage;
    civ.stageYears = 1e9;
    // Medio planeta de montañas.
    const map0 = planetSurface(world, rules, p, star);
    paintSurface(
      world,
      rules,
      p,
      'raise',
      tilesAt(map0, 'plain').filter((_, i) => i % 2 === 0),
    );
    const map = planetSurface(world, rules, p, star);
    expect(tilesAt(map, 'mountain').length).toBeGreaterThan(100);
    const cities = lifeLayer(map, surfaceLifeInput(world, rules, p), s).cities;
    expect(cities.length).toBeGreaterThan(2);
    for (const c of cities) expect(level(map, c.tile)).not.toBe('mountain');
  });
});

describe('peces, puertos y caminos', () => {
  it('no hay peces ni puertos en el mar profundo', () => {
    const { world, star, p } = setup();
    startLife(world, p, star);
    const civ = createCiv(world, rules, p, star)!;
    civ.stage = stageIndex('electronic', rules);
    p.life!.stage = civ.stage;
    civ.stageYears = 1e9;
    const map = planetSurface(world, rules, p, star);
    const layer = lifeLayer(map, surfaceLifeInput(world, rules, p), s);
    const look = { rel: 4, look: { fields: true, roads: true, ports: true, roadLights: true } };
    const decor = surfaceDecor(
      map,
      layer,
      () => look as never,
      1,
      p.id,
      s.life,
      true,
      SURFACE.biomes,
      s.levels,
    );
    expect(decor.fish.length).toBeGreaterThan(0);
    for (const k of decor.fish) expect(level(map, k)).toBe('coast');
    for (const port of decor.ports) expect(level(map, port.tile)).toBe('coast');
  });

  it('el camino rodea la montaña que tiene delante', () => {
    const cols = 20;
    // De (0, 0) a (10, 5): el recto cruza una pared de montañas en las columnas 4 a 6, filas 1 a 4.
    const peak = (k: number) => {
      const i = k % cols;
      const j = Math.floor(k / cols);
      return i >= 4 && i <= 6 && j >= 1 && j <= 4;
    };
    const a = 0;
    const b = 5 * cols + 10;
    const path = roadPath(a, b, cols, peak);
    expect(path.filter(peak).length).toBe(0);
    expect(path[0]).toBe(a);
    expect(path[path.length - 1]).toBe(b);
    // Sin montañas, el recto.
    expect(roadPath(a, b, cols, () => false).length).toBe(11);
  });
});

describe('el meteorito deja hondonada', () => {
  it('las montañas de la zona quedan en llano', () => {
    const { world, star, p } = setup();
    const map0 = planetSurface(world, rules, p, star);
    const target = tilesAt(map0, 'plain')[50]!;
    paintSurface(world, rules, p, 'raise', [target]);
    expect(level(planetSurface(world, rules, p, star), target)).toBe('mountain');
    const r = structuredClone(rules);
    r.surface.disasters.meteor.extinctionChance = 0;
    strikeSurface(world, r, p, 'meteor', target);
    expect(level(planetSurface(world, rules, p, star), target)).toBe('plain');
  });
});
