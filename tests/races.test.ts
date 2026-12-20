// Razas de las civilizaciones (deseo del diseñador): datos, elección según el planeta, rasgos del
// retrato, sesgos de ritmo, clima y la personalidad elegida con el pincel Tribu.
import { describe, expect, it } from 'vitest';
import { rules } from '../src/rules/config';
import type { Rules } from '../src/rules/config';
import { civBias, longevityNote, personalityOf } from '../src/rules/civs';
import { COMPOSITION_LENGTH } from '../src/rules/groups';
import { stageIndex } from '../src/rules/life';
import {
  RACES,
  makeTraits,
  pickRace,
  raceOf,
  raceTolerates,
  raceWeights,
  type RacesData,
} from '../src/rules/races';
import type { Body } from '../src/sim/bodies';
import { createCiv } from '../src/sim/civ';
import { preferClimate } from '../src/sim/expansion';
import { startLife, updateLife } from '../src/sim/life';
import { formPlanets, planetClimate, reclassify, type Planet } from '../src/sim/planets';
import { addStar, createWorld, drainEvents, type World } from '../src/sim/world';
import { EYES } from '../src/render/portrait/eyes';
import { FEATURES, HAIR } from '../src/render/portrait/features';
import { HEADS } from '../src/render/portrait/heads';

const ALL_NEEDED = [1, 6, 7, 8, 13, 14, 15, 16, 22, 26, 29, 47, 50, 57, 78, 79, 92];

function star(world: World, x = 40, y = 30): Body {
  const composition = new Array<number>(COMPOSITION_LENGTH).fill(0);
  composition[0] = 70;
  composition[3] = 2;
  composition[4] = 2;
  return addStar(world, { mass: 1, x, y, composition }, rules);
}

function planet(world: World, host: Body, distance = 1): Planet {
  const p = formPlanets(world, rules, host, 1)[0]!;
  p.cls = 'rocky';
  p.distance = distance;
  p.bars = { iron: 0.2, rock: 0.4, water: 0.3, gases: 0.05, carbon: 0.05 };
  p.elements = [...ALL_NEEDED];
  reclassify(world, rules, p, host);
  drainEvents(world);
  return p;
}

const TEST_RACES: RacesData = {
  climateBias: 3,
  races: [
    { ...RACES.races[0]!, id: 'a', weight: 1, planetTypes: {}, climateK: [0, 100] },
    { ...RACES.races[0]!, id: 'b', weight: 1, planetTypes: { ocean: 2 }, climateK: [200, 300] },
  ],
};

describe('datos de las razas', () => {
  it('están las cinco razas base y los humanoides van primero y sin sesgos', () => {
    expect(RACES.races.map((r) => r.id)).toEqual([
      'human',
      'reptilian',
      'mantis',
      'tall_white',
      'grey',
    ]);
    expect(RACES.races[0]!.bias).toEqual({ alliance: 0, expansionPace: 1, labPace: 1 });
    expect(raceOf('nada').id).toBe('human');
  });

  it('cada rasgo de los datos tiene quien lo dibuje', () => {
    for (const r of RACES.races) {
      for (const h of r.look.heads) expect(HEADS[h], `${r.id}: cabeza ${h}`).toBeDefined();
      for (const e of r.look.eyeShapes) expect(EYES[e], `${r.id}: ojo ${e}`).toBeDefined();
      for (const h of r.look.hairStyles) expect(HAIR[h], `${r.id}: pelo ${h}`).toBeDefined();
      for (const f of r.look.features) expect(FEATURES[f], `${r.id}: ${f}`).toBeDefined();
      expect(r.climateK[0]).toBeLessThan(r.climateK[1]);
      expect(r.look.height[0]).toBeLessThanOrEqual(r.look.height[1]);
    }
  });
});

describe('elegir raza', () => {
  it('el peso se multiplica por el tipo de planeta y por climateBias en su clima', () => {
    expect(raceWeights('rocky', 50, TEST_RACES)).toEqual([3, 1]);
    expect(raceWeights('ocean', 250, TEST_RACES)).toEqual([1, 6]);
  });

  it('la tirada reparte según los pesos', () => {
    // Pesos 1 y 6: hasta 1/7 sale la primera, después la segunda.
    expect(pickRace(0, 'ocean', 250, TEST_RACES).id).toBe('a');
    expect(pickRace(0.14, 'ocean', 250, TEST_RACES).id).toBe('a');
    expect(pickRace(0.15, 'ocean', 250, TEST_RACES).id).toBe('b');
    expect(pickRace(0.999, 'ocean', 250, TEST_RACES).id).toBe('b');
  });

  it('el clima: dentro de [mín, máx] vive a gusto', () => {
    const r = TEST_RACES.races[1]!;
    expect(raceTolerates(r, 200)).toBe(true);
    expect(raceTolerates(r, 300)).toBe(true);
    expect(raceTolerates(r, 301)).toBe(false);
  });
});

describe('rasgos del retrato', () => {
  it('la misma raza y semilla dan siempre los mismos rasgos, sacados de su lista', () => {
    for (const race of RACES.races) {
      for (let seed = 1; seed < 30; seed++) {
        const t = makeTraits(race, seed);
        expect(makeTraits(race, seed)).toEqual(t);
        expect(race.look.heads).toContain(t.head);
        expect(race.look.skin).toContain(t.skin);
        expect(race.look.eyes).toContain(t.eyes);
        expect(t.height).toBeGreaterThanOrEqual(race.look.height[0]);
        expect(t.height).toBeLessThanOrEqual(race.look.height[1]);
        if (t.hair) expect(race.look.hairStyles).toContain(t.hair);
      }
    }
  });

  it('las razas sin pelo nunca lo tienen y semillas distintas cambian algo', () => {
    const grey = raceOf('grey');
    const looks = new Set<string>();
    for (let seed = 1; seed < 40; seed++) {
      const t = makeTraits(grey, seed);
      expect(t.hair).toBeNull();
      looks.add(JSON.stringify(t));
    }
    expect(looks.size).toBeGreaterThan(3);
  });
});

describe('sesgos de la raza', () => {
  it('multiplican los ritmos de la personalidad y suman a la alianza', () => {
    const p = personalityOf('expansive', rules);
    const race = raceOf('mantis');
    const b = civBias('expansive', 'mantis', rules);
    const life = race.lifespan ?? 1;
    const lg = rules.life.longevity;
    expect(b.expansionPace).toBeCloseTo(
      p.expansionPace * race.bias.expansionPace * life ** lg.expansion,
    );
    expect(b.labPace).toBeCloseTo(p.labPace * race.bias.labPace * life ** -lg.lab);
    expect(b.alliance).toBeCloseTo(p.alliance + race.bias.alliance);
    expect(b.label).toBe(p.label);
  });

  it('los humanoides dejan la personalidad tal cual', () => {
    expect(civBias('scientific', 'human', rules)).toEqual(personalityOf('scientific', rules));
    expect(longevityNote('human')).toBeNull();
  });

  it('la esperanza de vida es un sesgo más: las longevas investigan antes y se expanden después', () => {
    const lg = rules.life.longevity;
    expect(lg.lab).toBeGreaterThan(0);
    expect(lg.expansion).toBeGreaterThan(0);
    // Con la misma personalidad y sin el sesgo propio de la raza, solo cuenta la vida.
    const only = (lifespan: number) => {
      const r = structuredClone(rules);
      const base = civBias('peaceful', 'human', r);
      return {
        lab: base.labPace * lifespan ** -lg.lab,
        expansion: base.expansionPace * lifespan ** lg.expansion,
      };
    };
    const long = raceOf('tall_white');
    const short = raceOf('mantis');
    expect(long.lifespan!).toBeGreaterThan(1);
    expect(short.lifespan!).toBeLessThan(1);
    // Menos ritmo = más rápido: la longeva, laboratorio más rápido y expansión más lenta.
    expect(only(long.lifespan!).lab).toBeLessThan(only(1).lab);
    expect(only(long.lifespan!).expansion).toBeGreaterThan(only(1).expansion);
    expect(only(short.lifespan!).lab).toBeGreaterThan(only(1).lab);
    expect(only(short.lifespan!).expansion).toBeLessThan(only(1).expansion);
    // civBias lo aplica encima del sesgo de la raza.
    const p = personalityOf('peaceful', rules);
    const b = civBias('peaceful', 'tall_white', rules);
    expect(b.labPace).toBeCloseTo(p.labPace * long.bias.labPace * long.lifespan! ** -lg.lab);
    // La ficha lo dice.
    expect(longevityNote('tall_white')).toMatch(/más ciencia/);
    expect(longevityNote('mantis')).toMatch(/más colonias/);
  });
});

describe('nacimiento de la civilización', () => {
  it('nace con raza y retrato; la misma partida da la misma raza', () => {
    const make = () => {
      const world = createWorld(rules, 7);
      const s = star(world);
      const p = planet(world, s);
      startLife(world, p, s);
      return createCiv(world, rules, p, s)!;
    };
    const a = make();
    const b = make();
    expect(RACES.races.map((r) => r.id)).toContain(a.race);
    expect(a.race).toBe(b.race);
    expect(a.look).toBe(b.look);
  });

  it('el pincel Tribu fija la personalidad sin cambiar nombre, bandera ni raza', () => {
    const make = (personality?: string) => {
      const world = createWorld(rules, 11);
      const s = star(world);
      const p = planet(world, s);
      startLife(world, p, s);
      return createCiv(world, rules, p, s, undefined, { personality })!;
    };
    const free = make();
    const other = rules.life.personalities.find((k) => k.id !== free.personality)!.id;
    const chosen = make(other);
    expect(chosen.personality).toBe(other);
    expect(chosen.name).toBe(free.name);
    expect(chosen.flag).toEqual(free.flag);
    expect(chosen.race).toBe(free.race);
    // Una personalidad que no existe se ignora: sale la del azar.
    expect(make('nada').personality).toBe(free.personality);
  });

  it('el evento civ_born dice su raza', () => {
    const world = createWorld(rules, 3);
    const s = star(world);
    const p = planet(world, s);
    startLife(world, p, s);
    const civ = createCiv(world, rules, p, s)!;
    const born = drainEvents(world).find((e) => e.type === 'civ_born');
    expect(born?.race).toBe(civ.race);
  });
});

describe('el clima de la raza', () => {
  /** Reglas sin colapsos ni subidas de etapa por tiempo. */
  function calm(): Rules {
    const r = structuredClone(rules);
    r.life.collapseChance = 0;
    r.life.atomSelfDestruct = 0;
    r.life.sharedPlanet = { ...r.life.sharedPlanet, birthChance: 0 };
    return r;
  }

  /** Una distancia (UA) a la que el planeta no es templado y está entre `lo` y `hi` kelvin. */
  function hotDistance(s: Body, p: Planet, lo: number, hi: number): number {
    for (let d = 1; d > 0.3; d -= 0.005) {
      p.distance = d;
      const c = planetClimate(p, s, rules);
      if (!c.temperate && c.tempK > lo && c.tempK <= hi) return d;
    }
    throw new Error('no hay distancia así');
  }

  function lifeAfterHeat(race: string): boolean {
    const r = calm();
    const world = createWorld(rules, 5);
    const s = star(world);
    const p = planet(world, s);
    startLife(world, p, s);
    const civ = createCiv(world, r, p, s)!;
    civ.race = race;
    civ.stage = stageIndex('tribes', r);
    civ.stageYears = -1e12;
    drainEvents(world);
    // Más calor del que aguantan los humanoides, pero no los reptilianos.
    p.distance = hotDistance(s, p, raceOf('human').climateK[1], raceOf('reptilian').climateK[1]);
    world.year += r.life.checkYears;
    updateLife(world, r, r.life.checkYears);
    return p.life !== null;
  }

  it('una raza en su clima sobrevive aunque el planeta deje de ser templado', () => {
    expect(lifeAfterHeat('reptilian')).toBe(true);
    expect(lifeAfterHeat('human')).toBe(false);
  });

  it('para colonizar prefiere los planetas de su clima, sin cambiar el orden del resto', () => {
    const world = createWorld(rules, 9);
    const s = star(world);
    const near = planet(world, s, 0.5);
    const mid = planet(world, s, 1);
    const far = planet(world, s, 3);
    const p0 = planet(world, s, 1);
    startLife(world, p0, s);
    const civ = createCiv(world, rules, p0, s)!;
    civ.race = 'human';
    const tolerated = [near, mid, far].filter((p) =>
      raceTolerates(raceOf('human'), planetClimate(p, s, rules).tempK),
    );
    const out = preferClimate(civ, s, rules, [near, mid, far]);
    expect(out.slice(0, tolerated.length)).toEqual(tolerated);
    expect(out).toHaveLength(3);
    expect(preferClimate(undefined, s, rules, [near, mid, far])).toEqual([near, mid, far]);
  });
});
