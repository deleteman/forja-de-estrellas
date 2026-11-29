// Lunas como cuerpos (fase 10, anexo 1 § 2; src/rules/moons.ts y src/sim/moons.ts): cuántas nacen
// por tipo de planeta, su marea y su océano, su composición, sus tipos como estrategias, que siguen
// a su planeta y la migración desde el número `moons` de la versión 15.
import { describe, expect, it } from 'vitest';
import { AchievementTracker } from '../src/achievements/tracker';
import { rules } from '../src/rules/config';
import { CARBON, COMPOSITION_LENGTH, IRON } from '../src/rules/groups';
import { MOONS, moonBars, moonCount, rollsOcean, tideOf, type MoonRules } from '../src/rules/moons';
import { seededRandom } from '../src/rules/names';
import { classifyPlanet } from '../src/rules/planetTypes/registry';
import { deserialize, serialize } from '../src/save/serialize';
import type { Body } from '../src/sim/bodies';
import {
  addBigMoon,
  bornIcy,
  MOON_ID_BASE,
  moonBody,
  moonsOf,
  updateMoons,
} from '../src/sim/moons';
import {
  destroyPlanet,
  ejectPlanet,
  findPlanet,
  formPlanets,
  planetFacts,
  type Planet,
} from '../src/sim/planets';
import { updateRogues } from '../src/sim/rogues';
import { addStar, createWorld, drainEvents, type World } from '../src/sim/world';

function enriched(metal = 0.06): number[] {
  const c = new Array<number>(COMPOSITION_LENGTH).fill(0);
  const m = 100 * metal;
  c[0] = (100 - m) * 0.75;
  c[1] = (100 - m) * 0.25;
  c[3] = m * 0.25;
  c[CARBON] = m * 0.05;
  c[4] = m * 0.7;
  c[IRON] = m * 0.2;
  c[5] = m * 0.05;
  return c;
}

function system(seed: number): { world: World; star: Body; planets: Planet[] } {
  const world = createWorld(rules, seed);
  const star = addStar(world, { mass: 1, x: 40, y: 30, composition: enriched() }, rules);
  const planets = formPlanets(world, rules, star, 8);
  return { world, star, planets };
}

const tracker = () => new AchievementTracker([], { count: () => 0, state: () => 0 }).toState();

describe('cuántas lunas nacen', () => {
  it('rocosos 0 a 2, gigantes gaseosos 2 a 6, helados 1 a 4 (y se llega a los dos extremos)', () => {
    const cases: [string, 'rocky' | 'giant', [number, number]][] = [
      ['ocean', 'rocky', [0, 2]],
      ['gas_giant', 'giant', [2, 6]],
      ['ice_giant', 'giant', [1, 4]],
    ];
    for (const [type, cls, [min, max]] of cases) {
      const seen = new Set<number>();
      for (let i = 0; i < 1000; i++) seen.add(moonCount(type, cls, i / 1000));
      expect(Math.min(...seen)).toBe(min);
      expect(Math.max(...seen)).toBe(max);
    }
  });

  it('pocas lunas son más probables que muchas', () => {
    let low = 0;
    let high = 0;
    for (let i = 0; i < 1000; i++) {
      const n = moonCount('gas_giant', 'giant', i / 1000);
      if (n === 2) low++;
      if (n === 6) high++;
    }
    expect(low).toBeGreaterThan(high);
  });

  it('con semilla: cada planeta nace con las de su tipo, y la misma semilla da las mismas', () => {
    let giants = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const { world, planets } = system(seed);
      for (const p of planets) {
        const n = moonsOf(world, p.id).length;
        const [min, max] = MOONS.count[p.type] ?? MOONS.count[p.cls]!;
        expect(n).toBeGreaterThanOrEqual(min);
        expect(n).toBeLessThanOrEqual(max);
        if (p.cls === 'giant') giants++;
      }
      const again = system(seed).world;
      expect(again.moons.map((m) => [m.type, m.moon, m.mass])).toEqual(
        world.moons.map((m) => [m.type, m.moon, m.mass]),
      );
    }
    expect(giants).toBeGreaterThan(0);
  });

  it('las lunas no mueven los ids de los planetas ni el azar del mundo', () => {
    const { world, planets } = system(3);
    expect(planets.map((p) => p.id)).toEqual(planets.map((_, i) => i + 1));
    expect(world.moons.length).toBeGreaterThan(0);
    expect(world.moons.every((m) => m.id >= MOON_ID_BASE)).toBe(true);
    const m = world.moons[0]!;
    expect(findPlanet(world, m.id)).toBe(m);
    // Cada luna nace con su `moon_born`.
    const born = drainEvents(world).filter((e) => e.type === 'moon_born');
    expect(born.map((e) => e.id)).toEqual(world.moons.map((q) => q.id));
  });
});

describe('marea y océano bajo el hielo', () => {
  it('las dos más cercanas de un gigante: alta y media; las demás y las de un rocoso, nada', () => {
    expect([0, 1, 2, 3].map((i) => tideOf(i, 'giant'))).toEqual(['high', 'medium', 'none', 'none']);
    expect([0, 1].map((i) => tideOf(i, 'rocky'))).toEqual(['none', 'none']);
  });

  it('en 10.000 tiradas: océano un 60 % con marea alta, un 30 % con media, nunca sin ella', () => {
    const rnd = seededRandom(1234);
    const share = (tide: 'high' | 'medium' | 'none') => {
      let n = 0;
      for (let i = 0; i < 10000; i++) if (rollsOcean(tide, rnd())) n++;
      return n / 10000;
    };
    expect(share('high')).toBeCloseTo(MOONS.tide.oceanChance.high!, 1);
    expect(share('medium')).toBeCloseTo(MOONS.tide.oceanChance.medium!, 1);
    expect(share('none')).toBe(0);
  });
});

describe('de qué están hechas', () => {
  it('copian a su planeta con menos gases', () => {
    const host = { iron: 0.02, rock: 0.03, water: 0.05, gases: 0.9, carbon: 0 };
    const bars = moonBars(host, false);
    expect(bars.gases).toBeLessThan(host.gases);
    expect(bars.rock).toBeGreaterThan(host.rock);
  });

  it('las de un gigante más allá de la línea de hielo llevan al menos icyWater de agua', () => {
    const host = { iron: 0.02, rock: 0.03, water: 0.05, gases: 0.9, carbon: 0 };
    const bars = moonBars(host, true);
    expect(bars.water).toBeCloseTo(MOONS.icyWater, 6);
    const sum = Object.values(bars).reduce((s, v) => s + v, 0);
    expect(sum).toBeCloseTo(1, 9);
  });

  it('el número de icyWater sale de los datos', () => {
    const m: MoonRules = { ...MOONS, icyWater: 0.8 };
    expect(
      moonBars({ iron: 0, rock: 0.5, water: 0.1, gases: 0.4, carbon: 0 }, true, m).water,
    ).toBeCloseTo(0.8, 6);
  });
});

describe('tipos de luna (estrategias de MOON_TYPES)', () => {
  const facts = (over: Partial<ReturnType<typeof planetFacts>>) => ({
    cls: 'rocky' as const,
    distanceAU: 1,
    luminosity: 1,
    baseLuminosity: 1,
    heat: 0,
    bars: { iron: 0.3, rock: 0.6, water: 0.05, gases: 0.01, carbon: 0.04 },
    moon: { tide: 'none' as const, ocean: false, big: false },
    ...over,
  });
  const icyBars = { iron: 0.05, rock: 0.4, water: 0.5, gases: 0.05, carbon: 0 };

  it('rocosa, grande y volcánica cerca de la estrella', () => {
    expect(classifyPlanet(facts({}), rules)).toBe('rocky_moon');
    expect(classifyPlanet(facts({ moon: { tide: 'none', ocean: false, big: true } }), rules)).toBe(
      'big_moon',
    );
    expect(classifyPlanet(facts({ moon: { tide: 'high', ocean: false, big: false } }), rules)).toBe(
      'volcanic_moon',
    );
  });

  it('helada y con océano bajo el hielo lejos de la estrella', () => {
    const far = { distanceAU: 9, bars: icyBars };
    expect(classifyPlanet(facts(far), rules)).toBe('icy_moon');
    expect(
      classifyPlanet(facts({ ...far, moon: { tide: 'high', ocean: true, big: false } }), rules),
    ).toBe('under_ice_ocean');
    // Una helada con marea alta pero sin océano no es volcánica: es helada.
    expect(
      classifyPlanet(facts({ ...far, moon: { tide: 'high', ocean: false, big: false } }), rules),
    ).toBe('icy_moon');
  });

  it('un planeta nunca recibe un tipo de luna ni una luna uno de planeta', () => {
    const planet = { ...facts({}), moon: undefined };
    expect(classifyPlanet(planet, rules)).not.toMatch(/moon/);
    const types = new Set<string>();
    for (let seed = 1; seed <= 30; seed++)
      for (const m of system(seed).world.moons) types.add(m.type);
    for (const t of types) expect(Object.keys(MOONS.types)).toContain(t);
  });

  it('en sistemas de verdad salen lunas heladas y con océano bajo el hielo', () => {
    const types = new Set<string>();
    for (let seed = 1; seed <= 60; seed++)
      for (const m of system(seed).world.moons) types.add(m.type);
    expect(types).toContain('icy_moon');
    expect(types).toContain('under_ice_ocean');
  });
});

describe('siguen a su planeta', () => {
  function giantWithMoons(): { world: World; star: Body; giant: Planet } {
    for (let seed = 1; seed < 100; seed++) {
      const { world, star, planets } = system(seed);
      const giant = planets.find((p) => p.cls === 'giant' && moonsOf(world, p.id).length >= 2);
      if (giant) {
        drainEvents(world);
        return { world, star, giant };
      }
    }
    throw new Error('sin gigante con lunas');
  }

  it('al moverse el planeta, sus lunas van con él (misma estrella y distancia)', () => {
    const { world, giant } = giantWithMoons();
    giant.distance *= 1.3;
    updateMoons(world, rules);
    for (const m of moonsOf(world, giant.id)) expect(m.distance).toBe(giant.distance);
  });

  it('si el planeta se destruye, sus lunas se pierden (`moon_lost`)', () => {
    const { world, giant } = giantWithMoons();
    const n = moonsOf(world, giant.id).length;
    destroyPlanet(world, giant, 'erased');
    expect(moonsOf(world, giant.id)).toHaveLength(0);
    const lost = drainEvents(world).filter((e) => e.type === 'moon_lost');
    expect(lost).toHaveLength(n);
    expect(lost[0]).toMatchObject({ planetId: giant.id, cause: 'erased' });
  });

  it('un errante se lleva sus lunas y vuelven a girar a su alrededor al capturarlo', () => {
    const { world, star, giant } = giantWithMoons();
    const ids = moonsOf(world, giant.id).map((m) => m.id);
    ejectPlanet(world, giant, 'impact', star.x, star.y);
    expect(world.moons.filter((m) => m.hostPlanetId === giant.id)).toHaveLength(0);
    expect(world.rogues[0]!.moons!.map((m) => m.id)).toEqual(ids);
    const other = addStar(world, { mass: 1, x: star.x + 2, y: star.y }, rules);
    world.rogues[0]!.fromId = star.id;
    for (let i = 0; i < 400 && world.rogues.length > 0; i++) updateRogues(world, rules);
    expect(world.rogues).toHaveLength(0);
    updateMoons(world, rules);
    const back = moonsOf(world, giant.id);
    expect(back.map((m) => m.id).sort()).toEqual([...ids].sort());
    expect(back.every((m) => m.hostId === giant.hostId)).toBe(true);
    expect([star.id, other.id]).toContain(giant.hostId);
  });

  it('la luna grande de un choque es del tipo big_moon y se suma a las suyas', () => {
    const { world, star, giant } = giantWithMoons();
    const before = moonsOf(world, giant.id).length;
    const m = addBigMoon(world, rules, giant, star);
    expect(m.type).toBe('big_moon');
    expect(moonsOf(world, giant.id)).toHaveLength(before + 1);
  });

  it('helada solo si es de un gigante más allá de la línea de hielo', () => {
    expect(bornIcy({ cls: 'giant', distance: 20, baseLuminosity: 1 }, rules)).toBe(true);
    expect(bornIcy({ cls: 'giant', distance: 0.5, baseLuminosity: 1 }, rules)).toBe(false);
    expect(bornIcy({ cls: 'rocky', distance: 20, baseLuminosity: 1 }, rules)).toBe(false);
  });
});

describe('migración desde el número de lunas (versión 15 → 16)', () => {
  function asVersion15(world: World, moonsByPlanet: Record<number, number>): string {
    const data = JSON.parse(serialize(world, tracker(), 0));
    data.version = 15;
    delete data.world.moons;
    delete data.world.nextMoonId;
    for (const p of data.world.planets) p.moons = moonsByPlanet[p.id] ?? 0;
    return JSON.stringify(data);
  }

  it('cada planeta recibe tantas lunas como decía su número, con tipo, y las de un choque son grandes', () => {
    const { world, planets } = system(5);
    world.moons = [];
    const rocky = planets.find((p) => p.cls === 'rocky')!;
    rocky.history.push({ year: world.year, kind: 'impact', value: 'moon' });
    const counts: Record<number, number> = {};
    planets.forEach((p, i) => (counts[p.id] = i % 3));
    counts[rocky.id] = 2;
    const loaded = deserialize(asVersion15(world, counts), rules)!.world;
    for (const p of loaded.planets) {
      expect(moonsOf(loaded, p.id)).toHaveLength(counts[p.id]!);
      expect('moons' in p).toBe(false);
    }
    const total = Object.values(counts).reduce((s, n) => s + n, 0);
    expect(loaded.moons).toHaveLength(total);
    expect(loaded.nextMoonId).toBe(MOON_ID_BASE + total);
    expect(loaded.moons.every((m) => m.type !== '')).toBe(true);
    expect(moonsOf(loaded, rocky.id).filter((m) => m.type === 'big_moon')).toHaveLength(1);
  });

  it('una partida nueva guarda y carga sus lunas tal cual', () => {
    const { world } = system(9);
    const loaded = deserialize(serialize(world, tracker(), 0), rules)!.world;
    expect(loaded.moons).toEqual(world.moons);
    expect(loaded.nextMoonId).toBe(world.nextMoonId);
  });

  it('una luna hecha a mano lleva su planeta y la luz de su estrella', () => {
    const { world, planets } = system(2);
    const host = planets[0]!;
    const m = moonBody(
      host,
      { orbit: 3, angle: 0, tide: 'none', ocean: false, mass: 0.01, bars: host.bars },
      7,
      0,
    );
    expect(m).toMatchObject({
      hostPlanetId: host.id,
      hostId: host.hostId,
      distance: host.distance,
    });
    expect(world.planets).not.toContain(m);
  });
});
