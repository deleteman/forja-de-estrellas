// Tamaños de planeta (fase 9): masa del disco, radio, categoría y sus efectos (pequeños que pierden
// agua y aire, supertierras con más agua, más población y la trampa del espacio), choques que gana
// el más masivo y lo que se ve (radio en pantalla y la ficha).
import { describe, expect, it } from 'vitest';
import achievementsJson from '../data/achievements.json';
import { AchievementTracker, type AchievementDef } from '../src/achievements/tracker';
import { rules } from '../src/rules/config';
import { COMPOSITION_LENGTH } from '../src/rules/groups';
import { checkAdvance, lifeYears, stageIndex } from '../src/rules/life';
import {
  bornWater,
  formationMass,
  legacyMass,
  loseVolatiles,
  massText,
  planetRadius,
  radiusPx,
  sizeCategory,
  sizeRoll,
  stageTimeFactor,
  type MassInput,
} from '../src/rules/planetSizes';
import { planetPopulation } from '../src/rules/population';
import { deserialize, serialize } from '../src/save/serialize';
import { planetRadiusPx } from '../src/render/planetLook';
import { sizeNote, sizeRowText } from '../src/render/ui/sizeText';
import type { Body } from '../src/sim/bodies';
import { createCiv, homeSize, homeStageTime, updateCivs } from '../src/sim/civ';
import { advanceImpacts } from '../src/sim/impacts';
import { lifeStatus, startLife } from '../src/sim/lifeState';
import { formPlanets, movePlanet, reclassify, type Planet } from '../src/sim/planets';
import { categoryOf, massOf, updateSizes } from '../src/sim/planetSize';
import { addStar, createWorld, drainEvents, type World } from '../src/sim/world';

const S = rules.planets.sizes;
const base: MassInput = { cls: 'rocky', starMass: 1, metallicity: 0.02, iceRatio: 0.37, roll: 0.5 };
const cat = (id: string) => S.categories.find((c) => c.id === id)!;

function sun(world: World): Body {
  const composition = new Array<number>(COMPOSITION_LENGTH).fill(0);
  composition[0] = 70;
  composition[3] = 2;
  composition[4] = 2;
  return addStar(world, { mass: 1, x: 40, y: 30, composition }, rules);
}

function rockyAt(world: World, host: Body, distance: number, mass: number): Planet {
  const p = formPlanets(world, rules, host, 1)[0]!;
  p.cls = 'rocky';
  p.distance = distance;
  p.mass = mass;
  p.bars = { iron: 0.3, rock: 0.6, water: 0.05, gases: 0.01, carbon: 0.04 };
  reclassify(world, rules, p, host);
  drainEvents(world);
  return p;
}

describe('masa al formarse', () => {
  it('una estrella como el Sol a la distancia de la Tierra da una Tierra', () => {
    expect(formationMass(base, rules)).toBeCloseTo(1, 0);
  });

  it('crece con la masa de la estrella y la metalicidad, y los rocosos hacia la línea de hielo', () => {
    const m = formationMass(base, rules);
    expect(formationMass({ ...base, starMass: 2 }, rules)).toBeGreaterThan(m);
    expect(formationMass({ ...base, metallicity: 0.04 }, rules)).toBeGreaterThan(m);
    expect(formationMass({ ...base, iceRatio: 0.1 }, rules)).toBeLessThan(m);
  });

  it('los gigantes, más ligeros cuanto más lejos', () => {
    const g = { ...base, cls: 'giant' as const, iceRatio: 2 };
    expect(formationMass({ ...g, iceRatio: 10 }, rules)).toBeLessThan(formationMass(g, rules));
  });

  it('nunca sale de los topes de su clase, con cualquier azar', () => {
    for (const roll of [0, 0.5, 0.999]) {
      for (const starMass of [0.1, 1, 40]) {
        const r = formationMass({ ...base, roll, starMass, iceRatio: 5 }, rules);
        expect(r).toBeGreaterThanOrEqual(S.rocky.min);
        expect(r).toBeLessThanOrEqual(S.rocky.max);
        const g = formationMass({ ...base, cls: 'giant', roll, starMass, iceRatio: 0.1 }, rules);
        expect(g).toBeGreaterThanOrEqual(S.giant.min);
        expect(g).toBeLessThanOrEqual(S.giant.max);
      }
    }
  });

  it('cada planeta nuevo guarda su masa; el azar es suyo y no cambia el sistema', () => {
    const a = createWorld(rules, 7);
    const b = createWorld(rules, 7);
    const pa = formPlanets(a, rules, sun(a), 4);
    const pb = formPlanets(b, rules, sun(b), 4);
    expect(pa.every((p) => typeof p.mass === 'number')).toBe(true);
    expect(pa.map((p) => p.mass)).toEqual(pb.map((p) => p.mass));
    expect(a.rng).toEqual(b.rng);
  });
});

describe('partidas de antes de tener masa', () => {
  it('la masa se deriva con su semilla, siempre la misma, y no se guarda', () => {
    const world = createWorld(rules, 3);
    const p = formPlanets(world, rules, sun(world), 1)[0]!;
    delete p.mass;
    const m = massOf(p, rules);
    expect(m).toBe(legacyMass(p.cls, p.baseLuminosity, sizeRoll(p.id, p.bornYear, rules), rules));
    const tracker = { unlocked: [], seen: [], years: {} };
    const q = deserialize(serialize(world, tracker, 0), rules)!.world.planets[0]!;
    expect(q.mass).toBeUndefined();
    expect(massOf(q, rules)).toBe(m);
  });
});

describe('radio y categoría', () => {
  it('la Tierra mide un radio terrestre; un gigante no pasa de giantMax', () => {
    expect(planetRadius('rocky', 1, rules)).toBeCloseTo(1, 5);
    expect(planetRadius('giant', 4000, rules)).toBe(S.radius.giantMax);
  });

  it('en pantalla, de 1 a 3 px los rocosos y de 3 a 5 los gigantes', () => {
    expect(radiusPx('rocky', 0.05, rules)).toBe(1);
    expect(radiusPx('rocky', 1, rules)).toBe(2);
    expect(radiusPx('rocky', 10, rules)).toBe(3);
    expect(radiusPx('giant', 6, rules)).toBe(3);
    expect(radiusPx('giant', 318, rules)).toBe(5);
    expect(planetRadiusPx({ cls: 'rocky', mass: 0.05 } as Planet)).toBe(1);
  });

  it('cada masa cae en su categoría de la tabla', () => {
    expect(sizeCategory('rocky', 0.3, rules).id).toBe('small');
    expect(sizeCategory('rocky', 1, rules).id).toBe('earth');
    expect(sizeCategory('rocky', 4.2, rules).id).toBe('super_earth');
    expect(sizeCategory('giant', 15, rules).id).toBe('mini_neptune');
    expect(sizeCategory('giant', 318, rules).id).toBe('giant');
  });

  it('la ficha dice «Supertierra · 4,2 Tierras»', () => {
    expect(massText(4.2)).toBe('4,2 Tierras');
    expect(massText(1)).toBe('1,0 Tierra');
    expect(massText(318)).toBe('318 Tierras');
    expect(sizeRowText({ cls: 'rocky', mass: 4.2 } as Planet, rules)[0]).toBe(
      'Supertierra · 4,2 Tierras',
    );
  });
});

describe('efectos del tamaño', () => {
  const bars = { iron: 0.3, rock: 0.5, water: 0.15, gases: 0.01, carbon: 0.04 };

  it('las supertierras nacen con más agua; los de tamaño Tierra, igual', () => {
    expect(bornWater(bars, cat('super_earth')).water).toBeGreaterThan(bars.water);
    expect(bornWater(bars, cat('earth'))).toBe(bars);
  });

  it('los pequeños pierden agua y aire con el tiempo; los demás no', () => {
    const after = loseVolatiles(bars, cat('small'), 1e9);
    const rate = cat('small').loseVolatilesPerMy!;
    expect(after.water / after.rock).toBeCloseTo((bars.water / bars.rock) * (1 - rate) ** 1000, 5);
    expect(after.gases).toBeLessThan(bars.gases);
    expect(loseVolatiles(bars, cat('earth'), 1e9)).toBe(bars);
  });

  it('un océano pequeño se seca: cambia de tipo con la causa «volatiles» y lo dice la ficha', () => {
    const world = createWorld(rules, 1);
    const s = sun(world);
    const p = rockyAt(world, s, 1, 0.2);
    p.bars = { iron: 0.2, rock: 0.5, water: 0.25, gases: 0.01, carbon: 0.04 };
    reclassify(world, rules, p, s);
    expect(p.type).toBe('ocean');
    drainEvents(world);
    expect(sizeNote(p, rules, null, false)).toBe('Rocoso pequeño: pierde agua y aire');
    for (let i = 0; i < 40 && p.type === 'ocean'; i++) updateSizes(world, rules, 1e8);
    expect(p.type).not.toBe('ocean');
    expect(drainEvents(world).find((e) => e.type === 'planet_type_changed')).toMatchObject({
      cause: 'volatiles',
    });
  });

  it('más población por ciudad en una supertierra', () => {
    const peoples = [{ civId: 1, rel: 1, progress: 1, cities: 4 }];
    const input = { peoples, complexTiles: 0, microbeTiles: 0 };
    const factor = cat('super_earth').popFactor!;
    const normal = planetPopulation(input, rules).intelligent;
    const big = planetPopulation({ ...input, density: factor }, rules).intelligent;
    expect(big).toBe(Math.round(normal * factor));
  });

  it('trampa de la supertierra: llegar a Espacial cuesta más', () => {
    const atom = stageIndex('atom', rules);
    const slow = cat('super_earth').stageTime!.space!;
    expect(slow).toBeGreaterThan(1);
    const all = Array.from({ length: 118 }, (_, i) => i + 1);
    const years = lifeYears(rules.life.stages[atom]!.durationMy!, rules);
    const stable = 1e12;
    expect(checkAdvance(atom, years, stable, all, rules).ok).toBe(true);
    const trap = cat('super_earth').stageTime;
    expect(checkAdvance(atom, years, stable, all, rules, 0, trap).ok).toBe(false);
    expect(checkAdvance(atom, years * slow, stable, all, rules, 0, trap).ok).toBe(true);
    expect(stageTimeFactor(cat('earth'), 'space')).toBe(1);
  });

  it('la civilización nacida en una supertierra lleva la trampa y la ficha lo dice', () => {
    const world = createWorld(rules, 1);
    const s = sun(world);
    const p = rockyAt(world, s, 1, 4.2);
    startLife(world, p, s);
    const civ = createCiv(world, rules, p, s)!;
    expect(homeStageTime(world, rules, civ)).toEqual(cat('super_earth').stageTime);
    civ.stage = stageIndex('atom', rules);
    expect(sizeNote(p, rules, lifeStatus(world, rules, p), true)).toBe(
      `Supertierra: llegar a Espacial tarda ×${cat('super_earth').stageTime!.space}`,
    );
    expect(sizeNote(p, rules, lifeStatus(world, rules, p), false)).toBeNull();
    expect(categoryOf(p, rules).id).toBe('super_earth');
  });
});

describe('en un choque gana el más masivo', () => {
  it('el lanzado, si pesa más, se queda (con su nombre) donde estaba el otro y suma las masas', () => {
    const calm = structuredClone(rules);
    calm.planets.impacts.grazeChance = 0;
    const world = createWorld(rules, 1);
    const s = sun(world);
    const target = rockyAt(world, s, 1, 1);
    const striker = rockyAt(world, s, 1.05, 3);
    striker.name = 'Grande';
    expect(movePlanet(world, rules, striker, target.distance)).toBe('impact');
    advanceImpacts(world, calm, calm.planets.impacts.travelSeconds);
    const ev = drainEvents(world);
    expect(ev.find((e) => e.type === 'planet_impact')).toMatchObject({ outcome: 'merge' });
    expect(world.planets.map((p) => p.name)).toEqual(['Grande']);
    expect(striker.distance).toBe(target.distance);
    expect(striker.mass).toBeCloseTo(4, 6);
  });
});

describe('logros de supertierras', () => {
  const defs = achievementsJson as unknown as AchievementDef[];
  const earned = (world: World) => {
    const t = new AchievementTracker(defs, { count: () => 0, state: () => 0 });
    for (const e of drainEvents(world)) t.onEvent(e);
    return t.unlockedList.map((u) => u.def.id);
  };

  it('Vida en una supertierra: la vida empieza en una; en una de tamaño Tierra, no', () => {
    const world = createWorld(rules, 1);
    const s = sun(world);
    const big = rockyAt(world, s, 1, 4.2);
    const earth = rockyAt(world, s, 1.3, 1);
    startLife(world, earth, s);
    expect(earned(world)).not.toContain('vida_supertierra');
    startLife(world, big, s);
    expect(earned(world)).toContain('vida_supertierra');
  });

  it('Trampa de gravedad: la civilización nacida en una supertierra llega a Espacial', () => {
    for (const [mass, gets] of [
      [4.2, true],
      [1, false],
    ] as const) {
      const world = createWorld(rules, 1);
      const s = sun(world);
      const p = rockyAt(world, s, 1, mass);
      startLife(world, p, s);
      const civ = createCiv(world, rules, p, s)!;
      expect(homeSize(world, rules, civ)).toBe(mass > 2 ? 'super_earth' : 'earth');
      p.elements = Array.from({ length: 118 }, (_, i) => i + 1);
      civ.stage = stageIndex('atom', rules);
      civ.stageYears = 1e12;
      drainEvents(world);
      updateCivs(world, rules, 0);
      expect(civ.stage).toBe(stageIndex('space', rules));
      const ids = earned(world);
      expect(ids).toContain('despegue');
      expect(ids.includes('trampa_gravedad')).toBe(gets);
    }
  });
});
