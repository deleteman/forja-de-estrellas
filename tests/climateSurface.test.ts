// El clima sobre la superficie (fase 9, anexo 1 § 3): el mar sube o baja por niveles de relieve,
// los casquetes crecen o menguan, los biomas cambian por franja de latitud y, al subir el mar, las
// ciudades de la costa se hunden y la civilización que pierde la mitad baja una etapa.
import { describe, expect, it } from 'vitest';
import { CLIMATE, climateEffects } from '../src/rules/climate';
import { rules, type Rules } from '../src/rules/config';
import { COMPOSITION_LENGTH } from '../src/rules/groups';
import { stageIndex } from '../src/rules/life';
import {
  SURFACE,
  biomeIndex,
  latitude,
  type SurfaceClimate,
  type SurfaceInput,
  type SurfaceMap,
} from '../src/rules/surface';
import {
  capLatitude,
  surfaceClimateKey,
  surfaceClimateOf,
  surfaceWithClimate,
} from '../src/rules/surfaceClimate';
import { growthBiome, isFertile, lifeLayer } from '../src/rules/surfaceLife';
import { historyText, isCatastrophe } from '../src/render/ui/planetHistory';
import type { Body } from '../src/sim/bodies';
import { createCiv, type Civ } from '../src/sim/civ';
import { evaluateClimate } from '../src/sim/climate';
import { shiftCoasts } from '../src/sim/climateSea';
import { startLife } from '../src/sim/lifeState';
import { formPlanets, type Planet } from '../src/sim/planets';
import { planetSurface, surfaceInputOf, surfaceKey, surfaceLifeInput } from '../src/sim/surface';
import { addStar, createWorld, drainEvents, type World } from '../src/sim/world';

const S = rules.surface;
const B = SURFACE.biomes;
const idx = (id: string) => biomeIndex(id, B);
const SNOW = idx('snow');
const ICE = idx('sea_ice');
const isCap = (b: number) => b === SNOW || b === ICE;

function input(over: Partial<SurfaceInput> = {}): SurfaceInput {
  return { seed: 7, planetId: 3, type: 'rocky', cls: 'rocky', tempK: 268, water: 0.1, ...over };
}

function mapAt(level: number, over: Partial<SurfaceInput> = {}): SurfaceMap {
  const climate = surfaceClimateOf(level);
  return surfaceWithClimate(input({ ...over, ...(climate ? { climate } : {}) }), S);
}

const count = (m: SurfaceMap, ok: (b: number, k: number) => boolean) => {
  let n = 0;
  for (let k = 0; k < m.biome.length; k++) if (ok(m.biome[k]!, k)) n++;
  return n;
};
const latOf = (m: SurfaceMap, k: number) => latitude(Math.floor(k / m.cols), m.rows);

describe('lo que el clima le pide al mapa', () => {
  it('a 0 °C nada; cada umbral da su nivel del mar, sus casquetes y sus biomas', () => {
    expect(surfaceClimateOf(0)).toBeUndefined();
    const step = CLIMATE.surface.seaStep;
    expect(surfaceClimateOf(1)!.seaShift).toBe(0);
    expect(surfaceClimateOf(2)!.seaShift).toBeCloseTo(step);
    expect(surfaceClimateOf(4)!.seaShift).toBeCloseTo(2 * step);
    expect(surfaceClimateOf(-2)!.seaShift).toBeCloseTo(-step);
    expect(surfaceClimateOf(-3)!.seaShift).toBeCloseTo(-2 * step);
    expect(surfaceClimateOf(2)!.caps).toBe(0);
    expect(surfaceClimateOf(-3)!.caps).toBe(climateEffects(-3).caps);
    const warm = surfaceClimateOf(2)!.shifts.find((f) => f.to === 'desert')!;
    expect(warm.lat).toEqual(CLIMATE.surface.bands.warm);
  });

  it('la clave del mapa cambia con el umbral', () => {
    const keys = [0, 1, 2, 3, 4, -1, -2, -3].map((l) => surfaceClimateKey(surfaceClimateOf(l)));
    expect(new Set(keys).size).toBe(keys.length);
  });
});

describe('el nivel del mar', () => {
  it('subir un nivel inunda la tierra baja (sin tocar la barra de agua) y dos, más', () => {
    const base = mapAt(0);
    const up1 = mapAt(2);
    const up2 = mapAt(4);
    expect(up1.water).toBe(base.water);
    expect(up1.seaCount).toBeGreaterThan(base.seaCount);
    expect(up2.seaCount).toBeGreaterThan(up1.seaCount);
    for (let k = 0; k < base.rel.length; k++) {
      // Lo que ya era mar sigue siéndolo; lo que se inunda era tierra baja (menos de un nivel).
      if (base.rel[k]! < 0) expect(up1.rel[k]!).toBeLessThan(0);
      else if (up1.rel[k]! < 0) expect(base.rel[k]!).toBeLessThan(CLIMATE.surface.seaStep + 1e-6);
    }
  });

  it('bajarlo deja costa nueva', () => {
    expect(mapAt(-2).seaCount).toBeLessThan(mapAt(0).seaCount);
    expect(mapAt(-3).seaCount).toBeLessThan(mapAt(-2).seaCount);
  });

  it('lo puesto a mano no se mueve: la tierra subida sigue en pie a +4 °C', () => {
    const base = mapAt(0);
    let k = 0;
    while (base.rel[k]! >= 0) k++;
    const m = mapAt(4, { edits: { [k]: 'land' }, relief: { [k + 1]: 'plain' } });
    expect(m.rel[k]!).toBeGreaterThanOrEqual(0);
    expect(m.rel[k + 1]!).toBeGreaterThanOrEqual(0);
  });
});

describe('los casquetes', () => {
  it('hay casquete en un planeta frío y su borde está cerca del polo', () => {
    const lat = capLatitude(mapAt(0), isCap, CLIMATE.surface.caps.fullRow);
    expect(lat).toBeGreaterThan(0.5);
    expect(lat).toBeLessThan(1);
  });

  it('menguan con calor, desaparecen a +2 y crecen con frío hasta cubrir casi todo', () => {
    const caps = (level: number) => count(mapAt(level), (b) => isCap(b));
    expect(caps(2)).toBe(0);
    expect(caps(1)).toBeLessThan(caps(0));
    expect(caps(-1)).toBeGreaterThan(caps(0));
    expect(caps(-2)).toBeGreaterThan(caps(-1));
    expect(caps(-3)).toBeGreaterThan(caps(-2));
    expect(caps(-3)).toBeGreaterThan(mapAt(-3).biome.length / 3);
  });

  it('en el mar el casquete es mar helado y en la tierra nieve', () => {
    const m = mapAt(-2);
    for (let k = 0; k < m.biome.length; k++) {
      if (m.biome[k] === ICE) expect(m.rel[k]!).toBeLessThan(0);
      if (m.biome[k] === SNOW) expect(m.rel[k]!).toBeGreaterThanOrEqual(0);
    }
  });

  it('un planeta sin casquetes no los gana con frío', () => {
    const hot = { tempK: 330 };
    const grown = surfaceWithClimate(
      input({ ...hot, climate: { seaShift: 0, caps: 5, shifts: [] } }),
      S,
    );
    expect(count(mapAt(0, hot), isCap)).toBe(0);
    expect(count(grown, isCap)).toBe(0);
  });
});

describe('los biomas por franja', () => {
  const only = (shift: SurfaceClimate['shifts'][number]): SurfaceClimate => ({
    seaShift: 0,
    caps: 1,
    shifts: [shift],
  });

  it('la tundra fuera del casquete pasa a suelo donde crece pasto', () => {
    const cold = { tempK: 255 };
    const base = mapAt(0, cold);
    const m = surfaceWithClimate(
      input({ ...cold, climate: only({ from: 'snow', to: 'grass', lat: [0, 1] }) }),
      S,
    );
    const edge = capLatitude(base, isCap, CLIMATE.surface.caps.fullRow);
    let melted = 0;
    for (let k = 0; k < m.biome.length; k++) {
      if (base.biome[k] !== SNOW || m.biome[k] === SNOW) continue;
      melted++;
      expect(m.grow![k]).toBe(idx('grass'));
      expect(growthBiome(m, k, S, B)).toBe(idx('grass'));
    }
    expect(melted).toBeGreaterThan(0);
    // Lo que queda de nieve es casquete.
    for (let k = 0; k < m.biome.length; k++) {
      if (m.biome[k] === SNOW) expect(latOf(m, k) + Math.max(0, m.rel[k]!) * 0.5).toBeGreaterThanOrEqual(edge);
    }
  });

  it('+2 °C: en la franja cálida, donde crecería pasto ahora es desierto', () => {
    const warm = CLIMATE.surface.bands.warm!;
    const m = mapAt(2);
    const base = mapAt(0);
    const inWarm = (k: number) => latOf(m, k) >= warm[0] && latOf(m, k) <= warm[1];
    const grassy = (map: SurfaceMap, k: number) =>
      map.rel[k]! >= 0 && isFertile(map, k, B) && growthBiome(map, k, S, B) === idx('grass');
    expect(count(base, (_, k) => inWarm(k) && grassy(base, k))).toBeGreaterThan(0);
    expect(count(m, (_, k) => inWarm(k) && grassy(m, k))).toBe(0);
    expect(count(m, (b, k) => inWarm(k) && b === idx('desert'))).toBeGreaterThan(
      count(base, (b, k) => inWarm(k) && b === idx('desert')),
    );
  });

  it('+3 °C: los bosques pasan a pasto en todo el planeta', () => {
    const m = mapAt(3, { tempK: 285 });
    const base = mapAt(0, { tempK: 285 });
    const forest = (map: SurfaceMap) =>
      count(map, (_, k) => isFertile(map, k, B) && growthBiome(map, k, S, B) === idx('forest'));
    expect(forest(base)).toBeGreaterThan(0);
    expect(forest(m)).toBe(0);
  });

  it('−3 °C: solo tundra y hielo en la tierra', () => {
    const m = mapAt(-3);
    for (let k = 0; k < m.biome.length; k++) {
      if (m.rel[k]! >= 0) expect([SNOW]).toContain(m.biome[k]);
    }
  });

  it('lo pintado a mano no cambia', () => {
    const base = mapAt(0);
    let k = 0;
    while (base.rel[k]! < 0) k++;
    const m = mapAt(-3, { edits: { [k]: 'forest' } });
    expect(m.biome[k]).toBe(idx('forest'));
  });

  it('la vida crece con lo que dice el clima', () => {
    const m = mapAt(3, { tempK: 285 });
    const layer = lifeLayer(m, { seed: 7, planetId: 3, microbes: 1, complex: 1, peoples: [] }, S);
    expect([...layer.growth].includes(idx('forest'))).toBe(false);
    expect([...layer.growth].includes(idx('grass'))).toBe(true);
  });
});

// En la simulación: un planeta oceánico con una civilización y sus ciudades.
const ALL = [1, 6, 7, 8, 13, 14, 15, 16, 22, 26, 29, 47, 50, 57, 78, 79, 92];

function civWorld(): { world: World; star: Body; p: Planet; civ: Civ } {
  const world = createWorld(rules, 4);
  const c = new Array<number>(COMPOSITION_LENGTH).fill(0);
  c[0] = 70;
  const star = addStar(world, { mass: 1, x: 40, y: 30, composition: c }, rules);
  const p = formPlanets(world, rules, star, 1)[0]!;
  p.cls = 'rocky';
  p.type = 'ocean';
  p.distance = 1;
  p.heat = 0;
  p.bars = { iron: 0.2, rock: 0.5, water: 0.12, gases: 0.16, carbon: 0.02 };
  p.elements = [...ALL];
  startLife(world, p, star);
  const civ = createCiv(world, rules, p, star)!;
  civ.stage = stageIndex('industrial', rules);
  p.life!.stage = civ.stage;
  civ.stageYears = 1e9;
  drainEvents(world);
  return { world, star, p, civ };
}

function withStageDown(share: number): Rules {
  const r = structuredClone(rules);
  r.surface.disasters.cityLossForStageDown = share;
  return r;
}

function cities(world: World, r: Rules, p: Planet, star: Body, level: number) {
  return lifeLayer(planetSurface(world, r, p, star, level), surfaceLifeInput(world, r, p), r.surface)
    .cities;
}

describe('la costa en la simulación', () => {
  it('el mapa del planeta sale con su umbral de clima', () => {
    const { world, star, p } = civWorld();
    const key0 = surfaceKey(surfaceInputOf(world, rules, p, star));
    p.climateLevel = 2;
    expect(surfaceKey(surfaceInputOf(world, rules, p, star))).not.toBe(key0);
    expect(planetSurface(world, rules, p, star).seaCount).toBeGreaterThan(
      planetSurface(world, rules, p, star, 0).seaCount,
    );
  });

  it('a +2 °C el mar sube, hunde ciudades de la costa (ruinas) y lo apunta', () => {
    const { world, star, p } = civWorld();
    const before = cities(world, rules, p, star, 0);
    p.climate = 2.2;
    evaluateClimate(world, rules, p, 0);
    const events = drainEvents(world);
    const sea = events.find((e) => e.type === 'sea_level_changed')!;
    expect(sea).toMatchObject({ id: p.id, levels: 1, delta: 1 });
    const flood = events.find((e) => e.type === 'city_flooded')!;
    expect(flood.cities).toBeGreaterThan(0);
    const after = planetSurface(world, rules, p, star);
    for (const t of p.sunken ?? []) {
      expect(after.rel[t]!).toBeLessThan(0);
      expect(before.some((c) => c.tile === t)).toBe(true);
    }
    const kinds = p.history.map((h) => h.kind);
    expect(kinds).toContain('sea_level');
    expect(kinds).toContain('flooded');
  });

  it('si pierde la mitad o más de sus ciudades baja una etapa (si no, no)', () => {
    const industrial = stageIndex('industrial', rules);
    const a = civWorld();
    a.p.climate = 2.2;
    evaluateClimate(a.world, withStageDown(0.01), a.p, 0);
    expect(a.civ.stage).toBe(industrial - 1);
    const b = civWorld();
    b.p.climate = 2.2;
    evaluateClimate(b.world, withStageDown(1.01), b.p, 0);
    expect(b.civ.stage).toBe(industrial);
  });

  it('el mar que baja apunta costa nueva y no hunde nada', () => {
    const { world, star, p } = civWorld();
    p.climateLevel = -1;
    const r = shiftCoasts(world, rules, p, star, -1, -2)!;
    expect(r.seaAfter).toBe(-1);
    expect(r.lost).toEqual([]);
    const events = drainEvents(world);
    expect(events.find((e) => e.type === 'sea_level_changed')).toMatchObject({ delta: -1 });
    expect(events.some((e) => e.type === 'city_flooded')).toBe(false);
  });

  it('un umbral que no mueve el mar no hace nada; un gigante tampoco', () => {
    const { world, star, p } = civWorld();
    expect(shiftCoasts(world, rules, p, star, 0, 1)).toBeNull();
    p.cls = 'giant';
    expect(shiftCoasts(world, rules, p, star, 0, 2)).toBeNull();
  });

  it('la historia lo cuenta y la inundación es una catástrofe', () => {
    const up = { year: 0, kind: 'sea_level' as const, value: 1, from: 'up' };
    expect(historyText(up)).toContain('sube');
    expect(historyText({ ...up, from: 'down' })).toContain('baja');
    const flooded = { year: 0, kind: 'flooded' as const, value: 3 };
    expect(historyText(flooded)).toContain('3 ciudades');
    expect(isCatastrophe(flooded)).toBe(true);
  });
});
