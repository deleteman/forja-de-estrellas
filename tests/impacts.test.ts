// Choques entre planetas que se ven: fuerza del golpe, tabla de resultados, el viaje en segundos
// reales y lo que deja cada resultado.
import { describe, expect, it } from 'vitest';
import { addBigMoon } from '../src/sim/moons';
import achievementsJson from '../data/achievements.json';
import { AchievementTracker, type AchievementDef } from '../src/achievements/tracker';
import { rules } from '../src/rules/config';
import { COMPOSITION_LENGTH } from '../src/rules/groups';
import {
  chooseImpact,
  impactForce,
  impactLevel,
  magmaHeat,
  type ImpactBody,
} from '../src/rules/planetImpacts';
import { deserialize, serialize } from '../src/save/serialize';
import type { Body } from '../src/sim/bodies';
import { eraseBody, erasePlanet } from '../src/sim/erase';
import type { SimEvent } from '../src/sim/events';
import { advanceImpacts, impactProgress } from '../src/sim/impacts';
import { startLife, updateLife } from '../src/sim/life';
import {
  formPlanets,
  movePlanet,
  reclassify,
  updatePlanets,
  type Planet,
} from '../src/sim/planets';
import { addStar, createWorld, drainEvents, type World } from '../src/sim/world';

const R = rules.planets.impacts;
/** Las mismas reglas sin golpes rasantes: para probar cada resultado sin la tirada al azar. */
const CALM = structuredClone(rules);
CALM.planets.impacts.grazeChance = 0;
const TRAVEL = R.travelSeconds;
const ALL = R.travelSeconds + R.aftermathSeconds;

function sun(world: World): Body {
  const composition = new Array<number>(COMPOSITION_LENGTH).fill(0);
  composition[0] = 70;
  composition[3] = 2;
  composition[4] = 2;
  return addStar(world, { mass: 1, x: 40, y: 30, composition }, rules);
}

/** Un planeta de la clase dada a `distance` UA, con sus elementos. */
function planet(
  world: World,
  host: Body,
  distance: number,
  cls: 'rocky' | 'giant' = 'rocky',
  elements: number[] = [8, 26],
): Planet {
  const p = formPlanets(world, rules, host, 1)[0]!;
  p.cls = cls;
  p.distance = distance;
  // Misma masa por clase: a igualdad, gana el que recibe (las pruebas de tamaño la cambian).
  p.mass = cls === 'giant' ? 300 : 1;
  p.bars =
    cls === 'giant'
      ? { iron: 0.02, rock: 0.03, water: 0.05, gases: 0.9, carbon: 0 }
      : { iron: 0.3, rock: 0.6, water: 0.05, gases: 0.01, carbon: 0.04 };
  p.elements = [...elements];
  reclassify(world, rules, p, host);
  drainEvents(world);
  return p;
}

/** Lanza `striker` contra `target` desde `fromAU` y deja que el choque llegue. */
function crash(world: World, striker: Planet, target: Planet, fromAU: number): SimEvent[] {
  striker.distance = fromAU;
  expect(movePlanet(world, rules, striker, target.distance)).toBe('impact');
  advanceImpacts(world, CALM, TRAVEL);
  return drainEvents(world);
}

const find = (events: SimEvent[], type: string) => events.find((e) => e.type === type);
const rockyBody: ImpactBody = { cls: 'rocky', type: 'rocky' };
const snow: ImpactBody = { cls: 'rocky', type: 'snowball' };
const gasGiant: ImpactBody = { cls: 'giant', type: 'gas_giant' };

describe('fuerza del golpe', () => {
  it('es cuánto se lanza el planeta, en escala logarítmica', () => {
    expect(impactForce(1, 1)).toBe(0);
    expect(impactForce(1, Math.E)).toBeCloseTo(1, 10);
    expect(impactForce(Math.E, 1)).toBeCloseTo(1, 10);
    expect(impactForce(0, 1)).toBe(0);
  });

  it('suave hasta softMax (0,5), fuerte desde hardMin (1,2), brutal desde brutalMin (1,6)', () => {
    expect(R.softMax).toBe(0.5);
    expect(R.hardMin).toBe(1.2);
    expect(R.brutalMin).toBe(1.6);
    expect(impactLevel(0.5, rules)).toBe('soft');
    expect(impactLevel(0.51, rules)).toBe('medium');
    expect(impactLevel(1.19, rules)).toBe('medium');
    expect(impactLevel(1.2, rules)).toBe('hard');
    expect(impactLevel(1.59, rules)).toBe('hard');
    expect(impactLevel(1.6, rules)).toBe('brutal');
  });
});

describe('tabla de resultados', () => {
  it.each([
    [rockyBody, rockyBody, 'soft', 'merge'],
    [rockyBody, rockyBody, 'medium', 'moon'],
    [rockyBody, rockyBody, 'brutal', 'belt'],
    [snow, rockyBody, 'soft', 'water'],
    [snow, rockyBody, 'medium', 'water'],
    [snow, rockyBody, 'brutal', 'belt'],
    [snow, snow, 'medium', 'moon'],
    [rockyBody, gasGiant, 'brutal', 'rings'],
    [rockyBody, gasGiant, 'medium', 'swallow'],
    [gasGiant, rockyBody, 'brutal', 'swallow'],
    [gasGiant, gasGiant, 'soft', 'giant_merge'],
    [gasGiant, gasGiant, 'brutal', 'brown_dwarf'],
    [rockyBody, rockyBody, 'hard', 'strip'],
    [{ cls: 'rocky', type: 'iron' }, { cls: 'rocky', type: 'iron' }, 'hard', 'moon'],
    [snow, rockyBody, 'hard', 'water'],
    [rockyBody, gasGiant, 'hard', 'swallow'],
  ] as const)('%o contra %o, golpe %s → %s', (s, t, level, outcome) => {
    expect(chooseImpact(s, t, level)).toBe(outcome);
  });

  it('el océano de magma se enfría en magmaMy (50 millones de años)', () => {
    expect(R.magmaMy).toBe(50);
    expect(magmaHeat(0, rules)).toBe(R.magmaK);
    expect(magmaHeat(25e6, rules)).toBeCloseTo(R.magmaK / 2, 6);
    expect(magmaHeat(50e6, rules)).toBe(0);
    expect(magmaHeat(-1, rules)).toBe(0);
  });
});

describe('el choque se ve: dura segundos reales', () => {
  it('no pasa nada hasta que llega, y el desenlace se ve después', () => {
    const world = createWorld(rules, 1);
    const s = sun(world);
    const a = planet(world, s, 1);
    const b = planet(world, s, 0.6);
    expect(movePlanet(world, rules, b, 1)).toBe('impact');
    expect(find(drainEvents(world), 'planet_launched')).toMatchObject({ id: b.id, targetId: a.id });
    advanceImpacts(world, rules, TRAVEL / 2);
    expect(world.planets).toHaveLength(2);
    expect(impactProgress(world.impacts[0]!, rules)).toEqual({ travel: 0.5, aftermath: null });
    advanceImpacts(world, rules, TRAVEL / 2);
    expect(world.planets).toHaveLength(1);
    expect(world.impacts[0]!.outcome).toBe('moon');
    advanceImpacts(world, rules, R.aftermathSeconds);
    expect(world.impacts).toEqual([]);
  });

  it('mientras viaja, ninguno de los dos se puede volver a empujar', () => {
    const world = createWorld(rules, 1);
    const s = sun(world);
    const a = planet(world, s, 1);
    const b = planet(world, s, 0.6);
    const c = planet(world, s, 3);
    movePlanet(world, rules, b, 1);
    expect(movePlanet(world, rules, b, 2)).toBe('busy');
    expect(movePlanet(world, rules, a, 2)).toBe('busy');
    expect(movePlanet(world, rules, c, 1)).toBe('busy');
  });

  it('si el otro planeta desaparece antes de llegar, el choque se cancela', () => {
    const world = createWorld(rules, 1);
    const s = sun(world);
    const a = planet(world, s, 1);
    const b = planet(world, s, 0.6);
    movePlanet(world, rules, b, 1);
    erasePlanet(world, a);
    advanceImpacts(world, rules, ALL);
    expect(world.impacts).toEqual([]);
    expect(world.planets).toEqual([b]);
  });
});

describe('cada resultado', () => {
  it('fusión (golpe suave): un planeta con lo de los dos', () => {
    const world = createWorld(rules, 1);
    const s = sun(world);
    const a = planet(world, s, 1, 'rocky', [8, 26]);
    const b = planet(world, s, 0.8, 'rocky', [14, 29]);
    const moon = addBigMoon(world, rules, b, s);
    const events = crash(world, b, a, 0.8);
    expect(find(events, 'planet_impact')).toMatchObject({ outcome: 'merge', level: 'soft' });
    expect(find(events, 'planet_destroyed')).toMatchObject({ id: b.id, cause: 'merger' });
    expect(a.elements).toEqual([8, 14, 26, 29]);
    expect(moon.hostPlanetId).toBe(a.id);
    expect(a.moltenSince).toBeNull();
  });

  it('luna (golpe medio): +1 luna y océano de magma que mata la vida y luego se enfría', () => {
    const world = createWorld(rules, 1);
    const s = sun(world);
    const a = planet(world, s, 1);
    const b = planet(world, s, 0.4);
    const typeBefore = a.type;
    startLife(world, a, s);
    drainEvents(world);
    const events = crash(world, b, a, 0.4);
    expect(find(events, 'moon_formed')).toMatchObject({ id: a.id, moons: 1 });
    expect(find(events, 'planet_impact')).toMatchObject({ outcome: 'moon', molten: true });
    expect(a.type).toBe('lava');
    world.year += 1e4;
    updateLife(world, rules, 1e4);
    expect(find(drainEvents(world), 'life_ended')).toMatchObject({ cause: 'impact', id: a.id });
    world.year += R.magmaMy * 1e6;
    updatePlanets(world, rules);
    expect(a.moltenSince).toBeNull();
    expect(a.type).toBe(typeBefore);
  });

  it('cinturón (golpe brutal): se rompen los dos y queda un cinturón en esa órbita', () => {
    const world = createWorld(rules, 1);
    const s = sun(world);
    const a = planet(world, s, 1);
    const b = planet(world, s, 0.15);
    const events = crash(world, b, a, 0.15);
    expect(world.planets).toEqual([]);
    expect(find(events, 'belt_formed')).toMatchObject({ hostId: s.id, distance: 1 });
    expect(world.belts).toHaveLength(1);
    expect(
      events.filter((e) => e.type === 'planet_destroyed').every((e) => e.cause === 'shattered'),
    ).toBe(true);
  });

  it('el cinturón desaparece con su estrella', () => {
    const world = createWorld(rules, 1);
    const s = sun(world);
    crash(world, planet(world, s, 0.15), planet(world, s, 1), 0.15);
    eraseBody(world, rules, s);
    expect(world.belts).toEqual([]);
  });

  it('agua por impacto: una bola de nieve vuelve oceánico a un rocoso seco', () => {
    const world = createWorld(rules, 1);
    const s = sun(world);
    const a = planet(world, s, 1);
    const ice = planet(world, s, 3);
    expect(ice.type).toBe('snowball');
    expect(a.type).toBe('rocky');
    const events = crash(world, ice, a, 3);
    expect(find(events, 'planet_impact')).toMatchObject({ outcome: 'water' });
    expect(a.type).toBe('ocean');
    expect(a.bars.water).toBeGreaterThan(0.1);
  });

  it('anillos: un rocoso lanzado con fuerza contra un gigante', () => {
    const world = createWorld(rules, 1);
    const s = sun(world);
    const g = planet(world, s, 8, 'giant');
    const r = planet(world, s, 1);
    const events = crash(world, r, g, 1);
    expect(find(events, 'rings_formed')).toMatchObject({ id: g.id });
    expect(g.rings).toBe(true);
    expect(world.planets).toEqual([g]);
  });

  it('el gigante se traga a un rocoso que llega despacio y gana sus elementos', () => {
    const world = createWorld(rules, 1);
    const s = sun(world);
    const g = planet(world, s, 8, 'giant', [1, 2]);
    const r = planet(world, s, 6, 'rocky', [26, 92]);
    const ironBefore = g.bars.iron;
    const events = crash(world, r, g, 6);
    expect(find(events, 'planet_impact')).toMatchObject({ outcome: 'swallow' });
    expect(find(events, 'planet_destroyed')).toMatchObject({ id: r.id, cause: 'swallowed' });
    expect(g.elements).toEqual([1, 2, 26, 92]);
    expect(g.bars.iron).toBeGreaterThan(ironBefore);
    expect(g.rings).toBe(false);
  });
});

describe('guardado', () => {
  it('un choque a medias y un cinturón sobreviven a guardar y cargar', () => {
    const world = createWorld(rules, 1);
    const s = sun(world);
    crash(world, planet(world, s, 0.15), planet(world, s, 1), 0.15);
    const a = planet(world, s, 2);
    const b = planet(world, s, 1.5);
    movePlanet(world, rules, b, a.distance);
    const loaded = deserialize(serialize(world, { unlocked: [], seen: [], years: {} }, 0), rules)!;
    expect(loaded.world.belts).toEqual(world.belts);
    expect(loaded.world.impacts).toEqual(world.impacts);
    advanceImpacts(loaded.world, rules, ALL);
    expect(loaded.world.planets.map((p) => p.id)).toEqual([a.id]);
  });

  it('una partida de la versión 4 carga sin choques ni anillos', () => {
    const world = createWorld(rules, 1);
    planet(world, sun(world), 1);
    const raw = JSON.parse(serialize(world, { unlocked: [], seen: [], years: {} }, 0));
    raw.version = 4;
    for (const k of ['impacts', 'nextImpactId', 'belts', 'nextBeltId']) delete raw.world[k];
    for (const p of raw.world.planets) {
      delete p.rings;
      delete p.moltenSince;
      delete p.impactHeatK;
    }
    const loaded = deserialize(JSON.stringify(raw), rules)!;
    expect(loaded.world.impacts).toEqual([]);
    expect(loaded.world.planets[0]).toMatchObject({
      rings: false,
      moltenSince: null,
      impactHeatK: 0,
    });
  });
});

describe('logros de choques', () => {
  const defs = achievementsJson as AchievementDef[];
  const unlocked = (events: SimEvent[]) => {
    const t = new AchievementTracker(defs, { count: () => 0, state: () => 0 });
    for (const e of events) t.onEvent(e);
    return t.unlockedList.map((u) => u.def.id);
  };
  const ev = (type: string, data: Record<string, unknown> = {}): SimEvent => ({
    type,
    year: 0,
    ...data,
  });

  it.each([
    ['cinturon', ev('belt_formed')],
    ['saturno', ev('rings_formed')],
    ['agua_del_cielo', ev('planet_impact', { outcome: 'water' })],
    ['gran_fusion', ev('planet_impact', { outcome: 'merge' })],
    ['luna', ev('moon_formed')],
  ])('%s', (id, e) => {
    expect(unlocked([e])).toContain(id);
  });
});
