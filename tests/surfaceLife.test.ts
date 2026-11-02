// Fase 5, sesión 2: la vida en casillas (microbios, pastos y bosques, ciudades y fronteras) y
// varias civilizaciones en un mismo planeta.
import { describe, expect, it } from 'vitest';
import { rules } from '../src/rules/config';
import { hasAbility } from '../src/rules/civs';
import { COMPOSITION_LENGTH } from '../src/rules/groups';
import { SURFACE, generateSurface, type SurfaceInput } from '../src/rules/surface';
import {
  citiesFor,
  cityName,
  isBorder,
  isFertile,
  lifeLayer,
  spread,
  tileDistance,
  type LifeLayerInput,
} from '../src/rules/surfaceLife';
import { paletteColor } from '../src/render/civLayer';
import { sceneOf } from '../src/render/surfaceScene';
import type { Body } from '../src/sim/bodies';
import { civPlanets, createCiv, killCiv, type Civ } from '../src/sim/civ';
import { loseSystem } from '../src/sim/expansion';
import { endLife, startLife } from '../src/sim/life';
import { formPlanets, type Planet } from '../src/sim/planets';
import { surfaceLifeInput } from '../src/sim/surface';
import { addStar, createWorld, drainEvents, type World } from '../src/sim/world';

const s = rules.surface;
const oceanIn: SurfaceInput = {
  seed: 21,
  planetId: 4,
  type: 'ocean',
  cls: 'rocky',
  tempK: 278,
  water: 0.1,
};
const map = generateSurface(oceanIn, s);
const none: LifeLayerInput = { seed: 21, planetId: 4, microbes: 0, complex: 0, peoples: [] };
const count = (a: ArrayLike<number>, ok: (v: number) => boolean) => Array.from(a).filter(ok).length;

describe('cómo se extiende la vida', () => {
  it('el camino más barato sale del origen y llega en orden', () => {
    const r = spread(map, [0], () => 1);
    expect(r.order[0]).toBe(0);
    for (let i = 1; i < r.order.length; i++) {
      expect(r.dist[r.order[i]!]).toBeGreaterThanOrEqual(r.dist[r.order[i - 1]!]!);
    }
    expect(r.order).toHaveLength(map.cols * map.rows);
    // Da la vuelta en horizontal: la casilla de la izquierda del borde está a un paso.
    expect(r.dist[map.cols - 1]).toBe(1);
  });

  it('con la misma semilla se extiende igual (reproducible)', () => {
    const input = { ...none, microbes: 0.3, complex: 0.4 };
    expect(lifeLayer(map, input, s)).toEqual(lifeLayer(map, input, s));
    const other = lifeLayer(map, { ...input, planetId: 5 }, s);
    expect(other.microbes).not.toEqual(lifeLayer(map, input, s).microbes);
  });

  it('los microbios tiñen justo esa fracción del mar, y solo el mar', () => {
    const half = lifeLayer(map, { ...none, microbes: 0.5 }, s);
    expect(count(half.microbes, (v) => v === 1)).toBe(Math.round(0.5 * map.seaCount));
    for (let k = 0; k < map.rel.length; k++)
      if (half.microbes[k]) expect(map.rel[k]).toBeLessThan(0);
    expect(count(lifeLayer(map, none, s).microbes, (v) => v === 1)).toBe(0);
    expect(count(lifeLayer(map, { ...none, microbes: 1 }, s).microbes, (v) => v === 1)).toBe(
      map.seaCount,
    );
  });

  it('crecen sin retroceder: lo que hay con poco tiempo sigue con más', () => {
    const a = lifeLayer(map, { ...none, microbes: 0.2, complex: 0.2 }, s);
    const b = lifeLayer(map, { ...none, microbes: 0.6, complex: 0.6 }, s);
    for (let k = 0; k < map.rel.length; k++) {
      if (a.microbes[k]) expect(b.microbes[k]).toBe(1);
      if (a.growth[k]! >= 0) expect(b.growth[k]).toBeGreaterThanOrEqual(0);
    }
  });

  it('la vida compleja cubre la tierra fértil con pasto y bosque, nunca el mar', () => {
    const full = lifeLayer(map, { ...none, complex: 1 }, s);
    const grows = new Set(SURFACE.biomes.flatMap((b, i) => (b.grows ? [i] : [])));
    let green = 0;
    for (let k = 0; k < map.rel.length; k++) {
      const g = full.growth[k]!;
      if (g < 0) continue;
      green++;
      expect(map.rel[k]).toBeGreaterThanOrEqual(0);
      expect(isFertile(map, k, SURFACE.biomes)).toBe(true);
      expect(grows.has(g)).toBe(true);
    }
    expect(green).toBeGreaterThan(0);
  });

  it('en un mundo de lava no crece nada', () => {
    const lava = generateSurface({ ...oceanIn, type: 'lava', tempK: 600 }, s);
    const layer = lifeLayer(lava, { ...none, microbes: 1, complex: 1 }, s);
    expect(count(layer.growth, (g) => g >= 0)).toBe(0);
  });
});

describe('ciudades y fronteras', () => {
  it('cada etapa tiene más ciudades, y crecen dentro de la etapa', () => {
    expect(citiesFor(-1, 1, s)).toBe(0);
    expect(citiesFor(0, 0, s)).toBe(1);
    expect(citiesFor(0, 1, s)).toBe(s.life.citiesPerStage[0]);
    expect(citiesFor(3, 1, s)).toBeGreaterThan(citiesFor(1, 1, s));
    expect(citiesFor(2, 0.5, s)).toBeGreaterThan(citiesFor(2, 0, s) - 1);
  });

  it('las ciudades salen en tierra habitable, separadas, con una capital por pueblo', () => {
    const layer = lifeLayer(
      map,
      { ...none, complex: 1, peoples: [{ civId: 1, tile: null, cities: 5 }] },
      s,
    );
    expect(layer.cities).toHaveLength(5);
    expect(layer.cities.filter((c) => c.capital)).toHaveLength(1);
    for (const c of layer.cities) {
      expect(isFertile(map, c.tile, SURFACE.biomes)).toBe(true);
      for (const d of layer.cities) {
        if (c !== d)
          expect(tileDistance(c.tile, d.tile, map.cols)).toBeGreaterThanOrEqual(s.life.citySpacing);
      }
    }
  });

  it('cada ciudad tiene nombre, siempre el mismo para la misma casilla', () => {
    expect(cityName(1, 2, 300)).toBe(cityName(1, 2, 300));
    expect(cityName(1, 2, 300).charAt(0)).toMatch(/[A-ZÁÉÍÓÚÑ]/);
    const names = new Set(Array.from({ length: 20 }, (_, i) => cityName(1, 2, i * 37)));
    expect(names.size).toBeGreaterThan(5);
  });

  it('dos pueblos se reparten el mapa con fronteras', () => {
    const land = map.rel.findIndex((r, k) => r > 0.05 && isFertile(map, k, SURFACE.biomes));
    const layer = lifeLayer(
      map,
      {
        ...none,
        peoples: [
          { civId: 1, tile: null, cities: 4 },
          { civId: 2, tile: land, cities: 4 },
        ],
      },
      s,
    );
    const owners = new Set(Array.from(layer.owner).filter((o) => o > 0));
    expect(owners).toEqual(new Set([1, 2]));
    expect(layer.cities.find((c) => c.civId === 2 && c.capital)!.tile).toBe(land);
    let borders = 0;
    for (let k = 0; k < map.rel.length; k++) if (isBorder(layer, map, k)) borders++;
    expect(borders).toBeGreaterThan(0);
  });
});

function sun(world: World): Body {
  const composition = new Array<number>(COMPOSITION_LENGTH).fill(0);
  composition[0] = 70;
  return addStar(world, { mass: 1, x: 40, y: 30, composition }, rules);
}

function oceanPlanet(world: World, star: Body): Planet {
  const p = formPlanets(world, rules, star, 1)[0]!;
  p.cls = 'rocky';
  p.type = 'ocean';
  p.distance = 1;
  p.heat = 0;
  p.bars = { iron: 0.1, rock: 0.4, water: 0.12, gases: 0.2, carbon: 0.18 };
  return p;
}

/** Un planeta con una civilización y un segundo pueblo de otra en su superficie. */
function sharedPlanet(): { world: World; star: Body; p: Planet; a: Civ; b: Civ } {
  const world = createWorld(rules, 9);
  const star = sun(world);
  const p = oceanPlanet(world, star);
  startLife(world, p, star);
  const a = createCiv(world, rules, p, star)!;
  // La segunda nace en otro planeta y se muda como pueblo (lo que hará el pincel Tribu).
  const q = oceanPlanet(world, star);
  startLife(world, q, star);
  const b = createCiv(world, rules, q, star)!;
  q.life = null;
  p.life!.peoples = [
    { civId: a.id, tile: null, since: 0 },
    { civId: b.id, tile: 200, since: 0 },
  ];
  drainEvents(world);
  return { world, star, p, a, b };
}

describe('la vida del planeta vista en su superficie', () => {
  it('los microbios llegan a todo el mar con el tiempo; la vida compleja después', () => {
    const world = createWorld(rules, 3);
    const star = sun(world);
    const p = oceanPlanet(world, star);
    startLife(world, p, star);
    expect(surfaceLifeInput(world, rules, p).microbes).toBe(0);
    world.year += (s.life.microbesFullMy / 2) * 1e6;
    expect(surfaceLifeInput(world, rules, p).microbes).toBeCloseTo(0.5, 2);
    expect(surfaceLifeInput(world, rules, p).complex).toBe(0);
    p.life!.stage = 1;
    p.life!.stageYears = (s.life.complexFullMy / 4) * 1e6;
    expect(surfaceLifeInput(world, rules, p).complex).toBeCloseTo(0.25, 2);
    p.life!.stage = 2;
    expect(surfaceLifeInput(world, rules, p).complex).toBe(1);
  });

  it('una colonia no trae vida propia, solo ciudades', () => {
    const { world, p, a } = sharedPlanet();
    p.life!.origin = 'colony';
    p.life!.peoples = undefined;
    world.year += 1e12;
    const input = surfaceLifeInput(world, rules, p);
    expect(input.microbes).toBe(0);
    expect(input.complex).toBe(0);
    expect(input.peoples).toEqual([
      {
        civId: a.id,
        tile: null,
        cities: expect.any(Number),
        domed: hasAbility(a.stage, 'surviveClimate', rules),
      },
    ]);
  });

  it('una civilización tiene ciudades de su color en la escena', () => {
    const { world, p, a } = sharedPlanet();
    const scene = sceneOf(world, rules, p)!;
    expect(scene.layer.cities.some((c) => c.civId === a.id && c.capital)).toBe(true);
    expect(scene.civs.get(a.id)!.color).toBe(paletteColor(a.flag.colors[0]));
  });
});

describe('varias civilizaciones en un planeta', () => {
  it('las dos viven en él', () => {
    const { world, p, a, b } = sharedPlanet();
    expect(civPlanets(world, a)).toContain(p);
    expect(civPlanets(world, b)).toContain(p);
  });

  it('si la de fuera pierde una guerra, sus ciudades pasan a la ganadora (cambian de color)', () => {
    const { world, star, p, a, b } = sharedPlanet();
    loseSystem(world, rules, b, star.id, 'war', a);
    expect(p.life!.peoples!.every((pp) => pp.civId === a.id)).toBe(true);
    expect(world.civs).not.toContain(b);
    const scene = sceneOf(world, rules, p)!;
    expect(scene.layer.cities.every((c) => c.civId === a.id)).toBe(true);
  });

  it('si pierde la que manda, el planeta y su pueblo son de la ganadora', () => {
    const { world, star, p, a, b } = sharedPlanet();
    loseSystem(world, rules, a, star.id, 'war', b);
    expect(p.life!.civId).toBe(b.id);
    expect(p.life!.stage).toBe(b.stage);
  });

  it('si desaparece una, la otra se queda y manda', () => {
    const { world, p, a, b } = sharedPlanet();
    killCiv(world, rules, a, 'collapse');
    expect(p.life!.civId).toBe(b.id);
    expect(p.life!.peoples!.map((pp) => pp.civId)).toEqual([b.id]);
  });

  it('una Plaga sobre la que manda no acaba con la vida si queda otra', () => {
    const { world, star, p, a, b } = sharedPlanet();
    loseSystem(world, rules, a, star.id, 'plague');
    expect(p.life).not.toBeNull();
    expect(p.life!.civId).toBe(b.id);
  });

  it('si se acaba la vida del planeta, se acaban las dos', () => {
    const { world, p, a, b } = sharedPlanet();
    endLife(world, rules, p, 'supernova');
    expect(world.civs).not.toContain(a);
    expect(world.civs).not.toContain(b);
  });
});
