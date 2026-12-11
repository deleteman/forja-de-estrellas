// Lunas habitables de gigante (fase 10, anexo 1 § 2, «Pandora»): un gigante en la zona templada
// (`habitableGiantOdds`, azar propio) tiene lunas templadas que son un planeta a todos los efectos
// (vida, Tribus, civilización, catástrofes); la luna grande acelera la vida de su planeta y, en la
// superficie de una luna de gigante, el gigante eclipsa el sol una vez por vuelta.
import { describe, expect, it } from 'vitest';
import { rules } from '../src/rules/config';
import type { Rules } from '../src/rules/config';
import { COMPOSITION_LENGTH } from '../src/rules/groups';
import { stageIndex } from '../src/rules/life';
import {
  MOONS,
  eclipseIndex,
  eclipsePeriod,
  eclipseShade,
  habitableGiantRoll,
  lifePace,
} from '../src/rules/moons';
import { hashSeed, seededRandom } from '../src/rules/names';
import { habitableZone } from '../src/rules/planets';
import { DISASTERS } from '../src/rules/naturalDisasters';
import { EclipseWatch, skyGiant } from '../src/render/moonSky';
import { lifeRows, tideRow } from '../src/render/ui/lifeTab';
import type { Body } from '../src/sim/bodies';
import { civPlanets } from '../src/sim/civ';
import { updateLife } from '../src/sim/life';
import { addBigMoon, moonBody, updateMoons } from '../src/sim/moons';
import {
  TEMPERATE_GIANT_SALT,
  formPlanets,
  lifeBodies,
  reclassify,
  type Planet,
} from '../src/sim/planets';
import { addStar, createWorld, drainEvents, emit, type World } from '../src/sim/world';

const ALL_NEEDED = [1, 6, 7, 8, 13, 14, 15, 16, 22, 26, 29, 47, 50, 57, 78, 79, 92];
const OLD = DISASTERS.bombardment.my * 1e6;

function calm(): Rules {
  const r = structuredClone(rules);
  r.life.collapseChance = 0;
  r.life.atomSelfDestruct = 0;
  r.life.sharedPlanet = { ...r.life.sharedPlanet, birthChance: 0, settleChance: 0 };
  return r;
}

function sun(world: World, mass = 1, x = 40, y = 30): Body {
  const composition = new Array<number>(COMPOSITION_LENGTH).fill(0);
  composition[0] = 70;
  composition[3] = 2;
  composition[4] = 2;
  return addStar(world, { mass, x, y, composition }, rules);
}

/** Un gigante a 1 UA de un Sol con una luna rocosa de agua y los elementos dados. */
function pandora(elements = ALL_NEEDED): { world: World; star: Body; giant: Planet; moon: Planet } {
  const world = createWorld(rules, 3);
  const star = sun(world);
  const giant = formPlanets(world, rules, star, 1)[0]!;
  world.moons = [];
  giant.cls = 'giant';
  giant.distance = 1;
  giant.bornYear = world.year - OLD;
  reclassify(world, rules, giant, star);
  const moon = moonBody(
    giant,
    {
      orbit: 8,
      angle: 0,
      tide: 'none',
      ocean: false,
      mass: 0.02,
      bars: { iron: 0.2, rock: 0.4, water: 0.3, gases: 0.05, carbon: 0.05 },
    },
    world.nextMoonId++,
    world.year,
  );
  moon.elements = [...elements];
  moon.bornYear = world.year - OLD;
  world.moons.push(moon);
  updateMoons(world, rules);
  drainEvents(world);
  return { world, star, giant, moon };
}

function pass(world: World, r: Rules, my: number, chunkMy = 10): string[] {
  const out: string[] = [];
  for (let t = 0; t < my; t += chunkMy) {
    world.year += chunkMy * 1e6;
    updateLife(world, r, chunkMy * 1e6);
    out.push(...drainEvents(world).map((e) => e.type));
  }
  return out;
}

describe('reglas puras', () => {
  it('el gigante templado sale con habitableGiantOdds, solo en estrellas tipo Sol que pueden tener gigantes', () => {
    expect(MOONS.habitableGiantOdds).toBe(0.15);
    expect(habitableGiantRoll('sunlike', true, 0.149)).toBe(true);
    expect(habitableGiantRoll('sunlike', true, 0.15)).toBe(false);
    expect(habitableGiantRoll('sunlike', false, 0)).toBe(false);
    expect(habitableGiantRoll('red_dwarf', true, 0)).toBe(false);
    let hits = 0;
    for (let i = 0; i < 10000; i++)
      if (habitableGiantRoll('sunlike', true, (i + 0.5) / 10000)) hits++;
    expect(hits).toBe(1500);
  });

  it('la luna grande acelera la vida un 20 %', () => {
    expect(lifePace(false)).toBe(1);
    expect(lifePace(true)).toBeCloseTo(1.2);
  });

  it('el eclipse llega una vez por vuelta, dura eclipseSeconds y oscurece como mucho eclipseDark', () => {
    const day = rules.surface.daySeconds;
    const period = eclipsePeriod(day);
    const len = MOONS.sky.eclipseSeconds;
    expect(period).toBe(day * MOONS.sky.eclipseEveryDays);
    expect(eclipseShade(len / 2, day)).toBeCloseTo(MOONS.sky.eclipseDark);
    expect(eclipseShade(len + 0.01, day)).toBe(0);
    expect(eclipseShade(period - 0.01, day)).toBe(0);
    expect(eclipseShade(period + len / 2, day)).toBeCloseTo(MOONS.sky.eclipseDark);
    expect(eclipseIndex(len / 2, day)).toBe(0);
    expect(eclipseIndex(period + len / 2, day)).toBe(1);
    expect(eclipseIndex(len + 1, day)).toBeNull();
  });
});

describe('el gigante en la zona templada al formarse el sistema', () => {
  /** ¿Tiene esta estrella tirada de gigante templado? (la misma semilla que formPlanets) */
  const rolled = (world: World, star: Body) =>
    habitableGiantRoll(
      star.type,
      star.mass >= rules.planets.giantMinMass,
      seededRandom(hashSeed(world.mapSeed, star.id, TEMPERATE_GIANT_SALT))(),
    );

  it('si la tirada sale, hay un gigante en la zona templada con lunas templadas', () => {
    let seen = 0;
    for (let seed = 1; seed < 400 && seen < 5; seed++) {
      const world = createWorld(rules, seed);
      const star = sun(world);
      if (!rolled(world, star)) continue;
      seen++;
      const planets = formPlanets(world, rules, star, 6);
      const [lo, hi] = habitableZone(planets[0]!.baseLuminosity, rules);
      const giant = planets.find((p) => p.cls === 'giant' && p.distance >= lo && p.distance <= hi);
      expect(giant).toBeDefined();
      const moons = world.moons.filter((m) => m.hostPlanetId === giant!.id);
      for (const m of moons) expect(m.moon?.giant).toBe(true);
      // La primera (marea alta) es volcánica; las demás, templadas.
      if (moons.length > 1)
        expect(moons.slice(1).every((m) => m.type === 'temperate_moon')).toBe(true);
    }
    expect(seen).toBe(5);
  });

  it('sale en un 15 % de los sistemas tipo Sol (2.000 semillas)', () => {
    let hits = 0;
    const n = 2000;
    for (let seed = 1; seed <= n; seed++) {
      const world = createWorld(rules, seed);
      if (rolled(world, sun(world))) hits++;
    }
    expect(hits / n).toBeGreaterThan(0.12);
    expect(hits / n).toBeLessThan(0.18);
  });

  it('no mueve el azar del mundo: con y sin gigante templado, lo demás sale igual', () => {
    const run = (odds: number) => {
      const saved = MOONS.habitableGiantOdds;
      MOONS.habitableGiantOdds = odds;
      try {
        const world = createWorld(rules, 11);
        const star = sun(world);
        const planets = formPlanets(world, rules, star, 6);
        return { rng: JSON.stringify(world.rng), angles: planets.map((p) => p.angle) };
      } finally {
        MOONS.habitableGiantOdds = saved;
      }
    };
    expect(run(1)).toEqual(run(0));
  });
});

describe('una luna templada es un planeta a todos los efectos', () => {
  it('es del tipo temperate_moon; la misma luna de un rocoso es rocky_moon', () => {
    const { world, star, giant, moon } = pandora();
    expect(moon.type).toBe('temperate_moon');
    giant.cls = 'rocky';
    reclassify(world, rules, giant, star);
    updateMoons(world, rules);
    expect(moon.moon?.giant).toBeUndefined();
    expect(moon.type).toBe('rocky_moon');
  });

  it('la vida aparece, llega a Tribus y la civilización la cuenta como suya', () => {
    const { world, moon } = pandora();
    const r = calm();
    const events = pass(world, r, 500 + 1500 + 1000 + 10);
    expect(events).toContain('life_started');
    expect(events).toContain('civ_born');
    const civ = world.civs[0]!;
    expect(civ.homeId).toBe(moon.id);
    expect(civ.stage).toBeGreaterThanOrEqual(stageIndex('tribe', rules));
    expect(civPlanets(world, civ)).toContain(moon);
    expect(lifeBodies(world)).toContain(moon);
  });

  it('sin CHNOPS no hay vida', () => {
    const { world, moon } = pandora([1, 6, 8]);
    pass(world, calm(), 600);
    expect(moon.life).toBeNull();
  });

  it('una supernova cercana la alcanza como a un planeta', () => {
    const { world, star, moon } = pandora();
    pass(world, calm(), 510);
    expect(moon.life).not.toBeNull();
    emit(world, { type: 'supernova', id: 999, x: star.x + 1, y: star.y, mass: 20 });
    updateLife(world, calm(), 1);
    expect(moon.lastCatastrophe).not.toBeNull();
  });
});

describe('la luna grande acelera la vida de su planeta', () => {
  it('el contador de estabilidad corre un 20 % más deprisa, y la ficha lo dice', () => {
    const world = createWorld(rules, 5);
    const star = sun(world);
    const [a, b] = formPlanets(world, rules, star, 2);
    world.moons = [];
    for (const p of [a!, b!]) {
      p.cls = 'rocky';
      p.distance = 1;
      p.bornYear = world.year - OLD;
      p.bars = { iron: 0.2, rock: 0.4, water: 0.3, gases: 0.05, carbon: 0.05 };
      p.elements = [...ALL_NEEDED];
      reclassify(world, rules, p, star);
    }
    addBigMoon(world, rules, a!, star);
    drainEvents(world);
    pass(world, calm(), 100);
    expect(b!.stableYears).toBeGreaterThan(0);
    expect(a!.stableYears / b!.stableYears).toBeCloseTo(1.2);
    expect(tideRow(world, b!)).toBeNull();
    const rows = lifeRows(world, rules, a!, null, 0);
    expect(rows.length).toBeGreaterThan(1);
    expect(tideRow(world, a!)).not.toBeNull();
  });
});

describe('el cielo de una luna de gigante', () => {
  it('ve a su gigante; una luna de un rocoso no', () => {
    const { world, giant, moon } = pandora();
    expect(skyGiant(world, moon)).toBe(giant);
    expect(skyGiant(world, giant)).toBeNull();
  });

  it('cada eclipse se avisa una sola vez (eclipse_seen)', () => {
    const watch = new EclipseWatch();
    const day = rules.surface.daySeconds;
    const len = MOONS.sky.eclipseSeconds;
    expect(watch.fresh(1, len * 0.2, day)).toBe(true);
    expect(watch.fresh(1, len * 0.6, day)).toBe(false);
    expect(watch.fresh(1, len + 1, day)).toBe(false);
    expect(watch.fresh(1, eclipsePeriod(day) + len * 0.5, day)).toBe(true);
    expect(watch.fresh(2, eclipsePeriod(day) + len * 0.5, day)).toBe(true);
  });
});
