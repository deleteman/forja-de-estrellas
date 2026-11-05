// Población del planeta y estadísticas de la vida (fase 5): reglas puras de rules/population.ts y
// rules/lifeStats.ts, el puente sim/population.ts, las muestras de la gráfica y la pestaña Vida.
import { describe, expect, it } from 'vitest';
import { rules } from '../src/rules/config';
import type { Rules } from '../src/rules/config';
import { COMPOSITION_LENGTH } from '../src/rules/groups';
import { HISTORY_COUNTS, historyCounts, lifeOrigin, surfaceStats } from '../src/rules/lifeStats';
import { stageIndex } from '../src/rules/life';
import {
  addSample,
  cityPopulation,
  isSharpDrop,
  planetPopulation,
  shortCount,
} from '../src/rules/population';
import { generateSurface, SURFACE } from '../src/rules/surface';
import { lifeLayer } from '../src/rules/surfaceLife';
import { lifeRows, pageRows, textLines } from '../src/render/ui/lifeTab';
import { measureText } from '../src/render/font';
import { PopCounter } from '../src/render/ui/popCounter';
import { birthNotice } from '../src/render/ui/lifeNotices';
import { drawPlanetSheet, planetTab, setPlanetTab } from '../src/render/ui/planetSheet';
import { THEME, UiFrame } from '../src/render/ui/widgets';
import { MIGRATIONS, deserialize, serialize } from '../src/save/serialize';
import type { Body } from '../src/sim/bodies';
import { createCiv } from '../src/sim/civ';
import { startLife, updateLife } from '../src/sim/life';
import { formPlanets, type Planet } from '../src/sim/planets';
import { civPopulation, populationInputOf, populationOf } from '../src/sim/population';
import { surfaceLifeInput } from '../src/sim/surface';
import { addStar, createWorld, drainEvents, type World } from '../src/sim/world';
import { RACES } from '../src/rules/races';

const P = rules.life.population;
const ALL_NEEDED = [1, 6, 7, 8, 13, 14, 15, 16, 22, 26, 29, 47, 50, 57, 78, 79, 92];

function fakeCtx(): CanvasRenderingContext2D {
  const state: Record<string | symbol, unknown> = { fillStyle: '', imageSmoothingEnabled: true };
  return new Proxy(state, {
    get: (t, k) => (k in t ? t[k] : () => undefined),
    set: (t, k, v) => ((t[k] = v), true),
  }) as unknown as CanvasRenderingContext2D;
}

function calm(): Rules {
  const r = structuredClone(rules);
  r.life.collapseChance = 0;
  r.life.atomSelfDestruct = 0;
  r.life.sharedPlanet = { ...r.life.sharedPlanet, birthChance: 0 };
  r.stars.flare.everyMyMin = 1e12;
  r.stars.flare.everyMyMax = 1e12;
  return r;
}

function setup(seed = 9): { world: World; s: Body; p: Planet } {
  const world = createWorld(rules, seed);
  const c = new Array<number>(COMPOSITION_LENGTH).fill(0);
  c[0] = 70;
  const s = addStar(world, { mass: 1, x: 40, y: 30, composition: c }, rules);
  const p = formPlanets(world, rules, s, 1)[0]!;
  p.cls = 'rocky';
  p.type = 'ocean';
  p.distance = 1;
  p.heat = 0;
  p.bars = { iron: 0.2, rock: 0.5, water: 0.12, gases: 0.16, carbon: 0.02 };
  p.elements = [...ALL_NEEDED];
  drainEvents(world);
  return { world, s, p };
}

describe('población: reglas', () => {
  it('cada ciudad crece de lo de la etapa anterior a lo de la suya', () => {
    expect(cityPopulation(0, 0, P)).toBe(Math.round(P.perCity[0]! * P.firstCityShare));
    expect(cityPopulation(0, 1, P)).toBe(P.perCity[0]);
    expect(cityPopulation(1, 0, P)).toBe(P.perCity[0]);
    expect(cityPopulation(1, 0.5, P)).toBe(Math.round((P.perCity[0]! + P.perCity[1]!) / 2));
    // Más allá de la lista, la última; antes de Tribus, nadie.
    expect(cityPopulation(99, 1, P)).toBe(P.perCity.at(-1));
    expect(cityPopulation(-1, 1, P)).toBe(0);
  });

  it('de unos miles en Tribus a cientos de millones por ciudad en Interestelar', () => {
    expect(P.perCity[0]).toBeGreaterThanOrEqual(1000);
    expect(P.perCity[0]).toBeLessThan(1e5);
    expect(P.perCity.at(-1)).toBeGreaterThanOrEqual(1e8);
    for (let i = 1; i < P.perCity.length; i++) {
      expect(P.perCity[i]).toBeGreaterThan(P.perCity[i - 1]!);
    }
  });

  it('suma ciudades × habitantes por civilización, animales y microbios por casilla', () => {
    const pop = planetPopulation(
      {
        peoples: [
          { civId: 1, rel: 1, progress: 1, cities: 3 },
          { civId: 2, rel: 0, progress: 1, cities: 2 },
        ],
        complexTiles: 10,
        microbeTiles: 4,
      },
      rules,
    );
    expect(pop.byCiv[1]).toBe(3 * P.perCity[1]!);
    expect(pop.byCiv[2]).toBe(2 * P.perCity[0]!);
    expect(pop.intelligent).toBe(pop.byCiv[1]! + pop.byCiv[2]!);
    expect(pop.animals).toBe(10 * P.animalsPerTile);
    expect(pop.microbes).toBe(4 * P.microbesPerTile);
  });

  it('una caída de más de dropShare es brusca', () => {
    expect(isSharpDrop(100, 100 * (1 - P.dropShare) - 1, rules)).toBe(true);
    expect(isSharpDrop(100, 100 * (1 - P.dropShare) + 1, rules)).toBe(false);
    expect(isSharpDrop(0, 0, rules)).toBe(false);
    expect(isSharpDrop(100, 200, rules)).toBe(false);
  });

  it('números cortos: miles, millones y notación con superíndice', () => {
    expect(shortCount(850)).toBe('850');
    expect(shortCount(12000)).toBe('12 mil');
    expect(shortCount(3_400_000)).toBe('3,4 millones');
    expect(shortCount(2e9)).toBe('2 mil millones');
    expect(shortCount(1e27)).toBe('10²⁷');
    expect(shortCount(3e26)).toBe('3·10²⁶');
  });
});

describe('muestras de la gráfica', () => {
  it('una cada `every` años; al llenarse se queda con la mitad y dobla el espaciado', () => {
    const r = structuredClone(rules);
    r.life.population.samples = 4;
    let s = addSample(undefined, [0, 1, 0], 10, r);
    s = addSample(s, [5, 50, 0], 10, r);
    expect(s.samples).toHaveLength(1);
    expect(s.max).toBe(50);
    for (let y = 10; y <= 40; y += 10) s = addSample(s, [y, y, 0], 10, r);
    expect(s.samples.length).toBeLessThanOrEqual(4);
    expect(s.every).toBe(20);
    expect(s.samples[0]![0]).toBe(0);
    expect(s.samples.at(-1)![0]).toBe(40);
    expect(s.max).toBe(50);
  });

  it('no cambia las estadísticas de entrada', () => {
    const a = addSample(undefined, [0, 1, 0], 10, rules);
    const b = addSample(a, [20, 2, 0], 10, rules);
    expect(a.samples).toHaveLength(1);
    expect(b.samples).toHaveLength(2);
  });

  it('cada comprobación de la vida apunta la población de los planetas con vida', () => {
    const r = calm();
    const { world, s, p } = setup();
    startLife(world, p, s);
    p.life!.stage = stageIndex('complex', r);
    createCiv(world, r, p, s);
    for (let i = 0; i < 5; i++) {
      world.year += r.life.checkYears;
      updateLife(world, r, r.life.checkYears);
    }
    expect(p.stats?.samples.length).toBeGreaterThan(1);
    expect(p.stats!.samples.length).toBeLessThanOrEqual(r.life.population.samples);
    expect(p.stats!.max).toBeGreaterThan(0);
  });
});

describe('población: desde la simulación', () => {
  it('con la capa de la superficie cuenta lo que se ve; sin ella, lo estima', () => {
    const { world, s, p } = setup();
    startLife(world, p, s);
    p.life!.stage = stageIndex('complex', rules);
    const civ = createCiv(world, rules, p, s)!;
    world.year += 50e6;
    const map = generateSurface(
      {
        seed: world.mapSeed,
        planetId: p.id,
        type: p.type,
        cls: p.cls,
        tempK: 288,
        water: p.bars.water,
      },
      rules.surface,
    );
    const layer = lifeLayer(map, surfaceLifeInput(world, rules, p), rules.surface);
    const seen = populationInputOf(world, rules, p, layer);
    expect(seen.peoples[0]!.cities).toBe(layer.cities.filter((c) => c.civId === civ.id).length);
    expect(seen.complexTiles).toBe([...layer.growth].filter((g) => g >= 0).length);
    const guess = populationOf(world, rules, p);
    expect(guess.byCiv[civ.id]).toBeGreaterThan(0);
    // En todos sus planetas: aquí solo hay uno.
    expect(civPopulation(world, rules, civ)).toBe(guess.byCiv[civ.id]);
  });

  it('el aviso de nacimiento dice su raza y su personalidad', () => {
    const { world, s, p } = setup();
    startLife(world, p, s);
    const civ = createCiv(world, rules, p, s)!;
    const born = drainEvents(world).find((e) => e.type === 'civ_born')!;
    const text = birthNotice(world, rules, born)!;
    expect(text).toContain(civ.name);
    expect(text).toContain(RACES.races.find((r) => r.id === civ.race)!.label);
  });
});

describe('contador animado', () => {
  it('cuenta hacia el nuevo valor y una caída brusca sale en rojo un rato', () => {
    const c = new PopCounter();
    expect(c.read('x', 1000, 0, rules).text).toBe('1 mil');
    // Sube poco a poco (escala logarítmica), y al final llega.
    const mid = c.read('x', 1e6, 0.1, rules);
    expect(mid.text).not.toBe('1 millones');
    expect(c.read('x', 1e6, 5, rules).text).toBe('1 millones');
    expect(c.read('x', 1e6, 5, rules).color).toBe(THEME.text);
    const drop = c.read('x', 1e5, 6, rules);
    expect(drop.color).not.toBe(THEME.text);
    expect(c.read('x', 1e5, 20, rules).color).toBe(THEME.text);
  });
});

describe('estadísticas de la vida', () => {
  it('tierra y mar, biomas de más a menos, temperaturas, plantas, microbios y territorio', () => {
    const map = generateSurface(
      { seed: 5, planetId: 2, type: 'ocean', cls: 'rocky', tempK: 288, water: 0.12 },
      rules.surface,
    );
    const n = map.cols * map.rows;
    const layer = lifeLayer(
      map,
      {
        seed: 5,
        planetId: 2,
        microbes: 1,
        complex: 1,
        peoples: [{ civId: 4, tile: null, cities: 3 }],
      },
      rules.surface,
    );
    const st = surfaceStats(map, layer, rules.surface);
    expect(st.land + st.sea).toBeCloseTo(1);
    expect(st.sea).toBeCloseTo(map.seaCount / n);
    expect(st.biomes.reduce((a, b) => a + b.share, 0)).toBeCloseTo(1);
    for (let i = 1; i < st.biomes.length; i++) {
      expect(st.biomes[i]!.share).toBeLessThanOrEqual(st.biomes[i - 1]!.share);
    }
    expect(st.minK).toBeLessThan(st.maxK);
    expect(st.microbes).toBeCloseTo(1);
    expect(st.plants).toBeGreaterThan(0);
    expect(st.cities[4]).toBe(layer.cities.length);
    expect(st.territory[4]).toBeGreaterThan(0);
    expect(st.territory[4]).toBeLessThanOrEqual(1);
    // Los dos desiertos de surface.json cuentan juntos.
    const labels = st.biomes.map((b) => b.label);
    expect(new Set(labels).size).toBe(labels.length);
    expect(SURFACE.biomes.filter((b) => b.label === 'Desierto').length).toBeGreaterThan(1);
  });

  it('cuenta lo vivido desde la historia', () => {
    const h = [
      { kind: 'extinct' },
      { kind: 'mutation' },
      { kind: 'mutation' },
      { kind: 'survived' },
      { kind: 'conquered' },
      { kind: 'civ_end', cause: 'war' },
      { kind: 'civ_stage', from: 'down', cause: 'collapse' },
      { kind: 'civ_stage', from: 'up', cause: 'time' },
      { kind: 'nuclear' },
    ];
    expect(historyCounts(h)).toEqual({
      extinctions: 1,
      mutations: 2,
      survived: 1,
      wars: 2,
      collapses: 1,
      nuclear: 1,
    });
    expect(HISTORY_COUNTS.length).toBe(6);
    expect(
      lifeOrigin([{ kind: 'life', from: 'a' }, { kind: 'x' }, { kind: 'life', from: 'b' }])?.from,
    ).toBe('b');
  });
});

describe('pestaña Vida', () => {
  it('reparte las filas en páginas sin partir ninguna', () => {
    const rows = [{ h: 30 }, { h: 30 }, { h: 30 }, { h: 50 }];
    const pages = pageRows(rows, 70);
    expect(pages.map((p) => p.length)).toEqual([2, 1, 1]);
    expect(pageRows([], 70)).toEqual([[]]);
  });

  it('un valor que no cabe junto a su etiqueta baja a las líneas de abajo, sin cortarse', () => {
    const w = 130;
    expect(textLines('Etapa', 'Industrial', w)).toEqual({ inline: true, below: [] });
    const long = textLines('Origen', 'llega vida de otro planeta por panspermia', w);
    expect(long.inline).toBe(false);
    expect(long.below.join(' ')).toBe('llega vida de otro planeta por panspermia');
    for (const line of long.below) expect(measureText(line)).toBeLessThanOrEqual(w);
    // Una etiqueta larga tampoco pisa la columna del valor.
    expect(textLines('Catástrofes resistidas', '2', w).inline).toBe(false);
  });

  it('sin vida lo dice; con civilización tiene su fila con retrato', () => {
    const { world, s, p } = setup();
    expect(lifeRows(world, rules, p, null, 0)).toHaveLength(1);
    startLife(world, p, s);
    const civ = createCiv(world, rules, p, s)!;
    const rows = lifeRows(world, rules, p, null, 0);
    expect(rows.some((r) => r.h >= 32)).toBe(true);
    expect(civ.race).toBeTruthy();
  });

  it('la ficha de planeta tiene la pestaña Vida si se le da el mundo', () => {
    const { world, s, p } = setup();
    startLife(world, p, s);
    createCiv(world, rules, p, s);
    const noop = () => undefined;
    const actions = { onClose: noop, onName: noop, onNameCiv: noop };
    let ui = new UiFrame();
    drawPlanetSheet(fakeCtx(), ui, p, s, rules, null, null, 0, actions);
    expect(ui.buttons.some((b) => b.id === 'sheet:tab:life')).toBe(false);
    ui = new UiFrame();
    drawPlanetSheet(fakeCtx(), ui, p, s, rules, null, null, 0, actions, world);
    ui.buttons.find((b) => b.id === 'sheet:tab:life')!.onPress!();
    expect(planetTab(p.id)).toBe('life');
    ui = new UiFrame();
    drawPlanetSheet(fakeCtx(), ui, p, s, rules, null, null, 0, actions, world);
    setPlanetTab(p.id, 'data');
  });
});

describe('guardado', () => {
  it('12 → 13: las civilizaciones viejas reciben raza y retrato', () => {
    const old = {
      version: 12,
      world: {
        civs: [
          { id: 1, name: 'A' },
          { id: 2, name: 'B' },
        ],
      },
    };
    const out = MIGRATIONS[12]!(old) as unknown as {
      version: number;
      world: { civs: Array<{ race: string; look: number; name: string }> };
    };
    expect(out.version).toBe(13);
    for (const c of out.world.civs) {
      expect(RACES.races.map((r) => r.id)).toContain(c.race);
      expect(Number.isInteger(c.look)).toBe(true);
    }
    expect(out.world.civs[0]!.name).toBe('A');
    // Siempre la misma raza para la misma civilización.
    expect(MIGRATIONS[12]!(old)).toEqual(out);
  });

  it('la raza y las muestras de población se guardan y se cargan', () => {
    const r = calm();
    const { world, s, p } = setup();
    startLife(world, p, s);
    const civ = createCiv(world, r, p, s)!;
    world.year += r.life.checkYears;
    updateLife(world, r, r.life.checkYears);
    const tracker = { unlocked: [], seen: [], years: {} };
    const loaded = deserialize(serialize(world, tracker, 0), r)!;
    const c2 = loaded.world.civs.find((c) => c.id === civ.id)!;
    expect(c2.race).toBe(civ.race);
    expect(c2.look).toBe(civ.look);
    expect(loaded.world.planets.find((x) => x.id === p.id)!.stats).toEqual(p.stats);
  });
});
