import { describe, expect, it } from 'vitest';
import { moonCountOf, moonsOf } from '../src/sim/moons';
import { rules } from '../src/rules/config';
import type { Rules } from '../src/rules/config';
import { CARBON, COMPOSITION_LENGTH, IRON } from '../src/rules/groups';
import { barsFromComposition } from '../src/rules/planets';
import type { Body } from '../src/sim/bodies';
import type { SimEvent } from '../src/sim/events';
import { ephemeralActive, touchEphemeral } from '../src/sim/lateElements';
import {
  cometHit,
  formPlanets,
  giftAsteroid,
  heatPlanet,
  movePlanet,
  namePlanet,
  planetsOf,
  reclassify,
  startDisk,
  throwIntoBlackHole,
  updatePlanets,
  type Planet,
} from '../src/sim/planets';
import { enterPhase, lifetimeYears, touchBody } from '../src/sim/star';
import { addStar, createWorld, drainEvents, removeBody, step, type World } from '../src/sim/world';
import { eject } from '../src/sim/ejecta';
import { advanceImpacts } from '../src/sim/impacts';
import { deserialize, serialize } from '../src/save/serialize';

/** Gas de segunda generación, como el que deja una supernova cerca. */
function enrichedComposition(metal = 0.06): number[] {
  const c = new Array<number>(COMPOSITION_LENGTH).fill(0);
  const total = 100;
  const m = total * metal;
  c[0] = (total - m) * 0.75;
  c[1] = (total - m) * 0.25;
  c[3] = m * 0.25;
  c[CARBON] = m * 0.05;
  c[4] = m * 0.7;
  c[IRON] = m * 0.2;
  c[5] = m * 0.05;
  return c;
}

function sunWithPlanets(world: World, count = 8, mass = 1): { star: Body; planets: Planet[] } {
  const star = addStar(world, { mass, x: 40, y: 30, composition: enrichedComposition() }, rules);
  const planets = formPlanets(world, rules, star, count);
  drainEvents(world);
  return { star, planets };
}

function rocky(world: World, star: Body, distance: number): Planet {
  const p = formPlanets(world, rules, star, 1)[0]!;
  // Sin el azar de la formación: composición del gas tal cual, sin lunas ni anillos.
  p.cls = 'rocky';
  p.bars = barsFromComposition(star.composition, 'rocky', rules);
  world.moons = world.moons.filter((m) => m.hostPlanetId !== p.id);
  p.rings = false;
  p.distance = distance;
  reclassify(world, rules, p, star);
  drainEvents(world);
  return p;
}

const types = (events: SimEvent[]) => events.map((e) => e.type);

/** Unas reglas iguales a las del juego con algún número cambiado. */
function withRules(patch: (r: Rules) => void): Rules {
  const r = structuredClone(rules);
  patch(r);
  return r;
}

describe('disco y formación', () => {
  it('una estrella de gas enriquecido forma un disco que se condensa en planetas', () => {
    const world = createWorld(rules);
    const star = addStar(
      world,
      { mass: 1, x: 40, y: 30, composition: enrichedComposition() },
      rules,
    );
    const count = startDisk(world, rules, star);
    expect(count).toBeGreaterThan(0);
    expect(drainEvents(world)).toMatchObject([
      { type: 'disk_formed', id: star.id, planets: count },
    ]);

    // El disco gira diskSeconds segundos reales antes de condensarse.
    const half = rules.planets.diskSeconds / 2;
    step(world, rules, rules.sim.stepYears, half);
    expect(world.planets).toHaveLength(0);
    step(world, rules, rules.sim.stepYears, half + 0.01);
    expect(world.planets).toHaveLength(count);
    const born = drainEvents(world).filter((e) => e.type === 'planet_born');
    expect(born).toHaveLength(count);
    expect(born[0]).toMatchObject({ hostId: star.id });
  });

  it('con gas primordial no hay disco', () => {
    const world = createWorld(rules);
    const comp = new Array<number>(COMPOSITION_LENGTH).fill(0);
    comp[0] = 75;
    comp[1] = 25;
    const star = addStar(world, { mass: 1, x: 40, y: 30, composition: comp }, rules);
    expect(startDisk(world, rules, star)).toBe(0);
    expect(drainEvents(world)).toHaveLength(0);
  });

  it('las enanas marrones no forman disco', () => {
    const world = createWorld(rules);
    const bd = addStar(
      world,
      { mass: 0.05, x: 40, y: 30, composition: enrichedComposition() },
      rules,
    );
    expect(startDisk(world, rules, bd)).toBe(0);
  });

  it('el número de planetas sube con la metalicidad', () => {
    const counts = [0.012, 0.025, 0.05].map((z) => {
      const world = createWorld(rules);
      const star = addStar(
        world,
        { mass: 1, x: 40, y: 30, composition: enrichedComposition(z) },
        rules,
      );
      return startDisk(world, rules, star);
    });
    expect(counts[0]).toBeLessThan(counts[1]!);
    expect(counts[1]).toBeLessThan(counts[2]!);
    expect(counts[2]).toBe(rules.planets.maxCount);
  });

  it('rocosos dentro de la línea de hielo, gigantes fuera; con la misma semilla, el mismo sistema', () => {
    const wa = createWorld(rules, 7);
    const wb = createWorld(rules, 7);
    const a = sunWithPlanets(wa).planets;
    const b = sunWithPlanets(wb).planets;
    expect(a.map((p) => [p.distance, p.type, moonCountOf(wa, p.id), p.rings])).toEqual(
      b.map((p) => [p.distance, p.type, moonCountOf(wb, p.id), p.rings]),
    );
    expect(wa.moons.map((m) => [m.type, m.moon])).toEqual(wb.moons.map((m) => [m.type, m.moon]));
    // Sin júpiteres calientes ni rocosos helados, la línea de hielo decide la clase.
    const strict = withRules((r) => {
      r.planets.formation.hotGiantChance = 0;
      r.planets.formation.rockyBeyondIceChance = 0;
    });
    const world = createWorld(strict, 7);
    const star = addStar(
      world,
      { mass: 1, x: 40, y: 30, composition: enrichedComposition() },
      strict,
    );
    for (const p of formPlanets(world, strict, star, 8)) {
      expect(p.cls).toBe(p.distance < rules.planets.iceLine ? 'rocky' : 'giant');
    }
    const ds = a.map((p) => p.distance);
    expect([...ds].sort((x, y) => x - y)).toEqual(ds);
  });

  it('los elementos presentes son los descubiertos cuyo grupo está en el gas', () => {
    const world = createWorld(rules);
    world.discovered[26] = { year: 0, factory: 'supernova', names: [] };
    world.discovered[79] = { year: 0, factory: 'kilonova', names: [] };
    const { planets } = sunWithPlanets(world, 1);
    expect(planets[0]!.elements).toContain(1);
    expect(planets[0]!.elements).toContain(26);
    expect(planets[0]!.elements).not.toContain(79);
  });
});

describe('cambios de fase de la estrella', () => {
  it('la gigante roja tuesta los interiores y deshiela las bolas de nieve', () => {
    const world = createWorld(rules);
    const { star } = sunWithPlanets(world, 0);
    const inner = rocky(world, star, 1);
    const snow = rocky(world, star, 2.2);
    expect(inner.type).toBe('ocean');
    expect(snow.type).toBe('snowball');

    enterPhase(world, star, 'red_giant');
    updatePlanets(world, rules);
    expect(inner.type).toBe('lava');
    expect(snow.type).not.toBe('snowball');
    const changes = drainEvents(world).filter((e) => e.type === 'planet_type_changed');
    expect(changes).toContainEqual(
      expect.objectContaining({ id: snow.id, fromType: 'snowball', cause: 'red_giant' }),
    );
    expect(snow.history.at(-1)).toMatchObject({ kind: 'type', from: 'snowball' });
  });

  it('una estrella tipo Sol pasa a gigante roja por su edad y el planeta cambia en ese paso', () => {
    const world = createWorld(rules);
    const { star } = sunWithPlanets(world, 0);
    const p = rocky(world, star, 1);
    star.age = lifetimeYears(star, rules) * rules.stars.phases.mainSequence - 1;
    step(world, rules);
    expect(star.phase).toBe('red_giant');
    expect(p.type).toBe('lava');
  });

  it('la enana blanca recién nacida aún calienta; al enfriarse deja todo congelado', () => {
    const world = createWorld(rules);
    const { star } = sunWithPlanets(world, 0);
    const p = rocky(world, star, 1);
    enterPhase(world, star, 'white_dwarf');
    updatePlanets(world, rules);
    expect(p.type).toBe('ocean');
    star.phaseYears = rules.remnants.whiteDwarfCooling.coolMy * 1e6;
    updatePlanets(world, rules);
    expect(p.type).toBe('snowball');
  });

  it('si la estrella desaparece, sus planetas se pierden', () => {
    const world = createWorld(rules);
    const { star, planets } = sunWithPlanets(world, 3);
    removeBody(world, star.id);
    updatePlanets(world, rules);
    expect(world.planets).toHaveLength(0);
    const lost = drainEvents(world).filter((e) => e.type === 'planet_destroyed');
    expect(lost).toHaveLength(planets.length);
    expect(lost[0]).toMatchObject({ cause: 'host_lost' });
  });
});

describe('poderes de sistema', () => {
  it('un cometa sube el agua y puede hacer oceánico un rocoso seco', () => {
    const world = createWorld(rules);
    const { star } = sunWithPlanets(world, 0);
    const p = rocky(world, star, 1);
    p.bars = { iron: 0.3, rock: 0.68, water: 0.01, gases: 0.005, carbon: 0.005 };
    reclassify(world, rules, p, star);
    expect(p.type).toBe('rocky');
    drainEvents(world);
    const before = p.bars.water;
    cometHit(world, rules, p);
    expect(p.bars.water).toBeGreaterThan(before);
    expect(p.type).toBe('ocean');
    expect(types(drainEvents(world))).toEqual(['comet_hit', 'planet_type_changed']);
  });

  it('el asteroide de regalo solo lleva elementos ya descubiertos', () => {
    const world = createWorld(rules);
    const { star } = sunWithPlanets(world, 0);
    const p = rocky(world, star, 1);
    expect(giftAsteroid(world, rules, p, 92)).toBe(false);
    world.discovered[92] = { year: 0, factory: 'kilonova', names: [] };
    expect(giftAsteroid(world, rules, p, 92)).toBe(true);
    expect(p.elements).toContain(92);
    expect(drainEvents(world)[0]).toMatchObject({ type: 'asteroid_gift', z: 92 });
  });

  it('calentar y enfriar cambian la temperatura un escalón', () => {
    const world = createWorld(rules);
    const { star } = sunWithPlanets(world, 0);
    const p = rocky(world, star, 2.2);
    expect(p.type).toBe('snowball');
    heatPlanet(world, rules, p, 1);
    heatPlanet(world, rules, p, 1);
    expect(p.heat).toBe(2);
    expect(p.type).not.toBe('snowball');
    heatPlanet(world, rules, p, -1);
    expect(p.heat).toBe(1);
  });

  it('empujar cambia la órbita, y muy lejos lo expulsa', () => {
    const world = createWorld(rules);
    const { star } = sunWithPlanets(world, 0);
    const p = rocky(world, star, 1);
    expect(movePlanet(world, rules, p, 0.39)).toBe('moved');
    expect(p.distance).toBeCloseTo(0.39, 6);
    expect(p.type).toBe('lava');
    drainEvents(world);
    expect(movePlanet(world, rules, p, rules.planets.ejectAU * 2)).toBe('ejected');
    expect(world.planets).toHaveLength(0);
    expect(drainEvents(world)[0]).toMatchObject({ type: 'planet_ejected', id: p.id });
  });

  it('dos rocosos que chocan dejan una luna', () => {
    const world = createWorld(rules);
    const { star } = sunWithPlanets(world, 0);
    const a = rocky(world, star, 1);
    const b = rocky(world, star, 0.6);
    // El choque ya no es instantáneo: se pone en marcha y se resuelve al llegar (golpe medio).
    expect(movePlanet(world, rules, b, 1.01)).toBe('impact');
    expect(moonCountOf(world, a.id)).toBe(0);
    advanceImpacts(world, rules, rules.planets.impacts.travelSeconds);
    expect(moonsOf(world, a.id).map((m) => m.type)).toEqual(['big_moon']);
    expect(planetsOf(world, star.id).map((p) => p.id)).toEqual([a.id]);
    expect(types(drainEvents(world))).toEqual(
      expect.arrayContaining(['planet_launched', 'planet_destroyed', 'moon_formed']),
    );
  });

  it('un rocoso contra un gigante: el gigante se lo traga y no hay luna', () => {
    const world = createWorld(rules);
    const { star, planets } = sunWithPlanets(world, 8);
    const giant = planets.find((p) => p.cls === 'giant')!;
    const small = planets.find((p) => p.cls === 'rocky')!;
    small.distance = giant.distance * 0.8; // golpe suave: el gigante se lo traga
    expect(movePlanet(world, rules, small, giant.distance)).toBe('impact');
    advanceImpacts(world, rules, rules.planets.impacts.travelSeconds);
    expect(world.planets.find((p) => p.id === giant.id)).toBeDefined();
    expect(world.planets.find((p) => p.id === small.id)).toBeUndefined();
    expect(types(drainEvents(world))).not.toContain('moon_formed');
    expect(star).toBeDefined();
  });

  it('tirar un planeta al agujero negro solo funciona si hay uno', () => {
    const world = createWorld(rules);
    const { planets } = sunWithPlanets(world, 2);
    expect(throwIntoBlackHole(world, planets[0]!)).toBe(false);
    addStar(world, { mass: 10, x: 80, y: 10, phase: 'black_hole' }, rules);
    expect(throwIntoBlackHole(world, planets[0]!)).toBe(true);
    expect(drainEvents(world).at(-1)).toMatchObject({
      type: 'planet_destroyed',
      cause: 'black_hole',
    });
  });

  it('nombrar un planeta lo apunta en el diario', () => {
    const world = createWorld(rules);
    const { planets } = sunWithPlanets(world, 1);
    expect(namePlanet(world, planets[0]!, '  Pepinia ')).toBe(true);
    expect(planets[0]!.name).toBe('Pepinia');
    expect(drainEvents(world)[0]).toMatchObject({ type: 'planet_named', name: 'Pepinia' });
  });
});

describe('elementos tardíos', () => {
  it('litio, berilio y boro llegan 100 millones de años después de una supernova', () => {
    const world = createWorld(rules);
    const comp = enrichedComposition(0);
    eject(world, rules, {
      factory: 'supernova',
      x: 30,
      y: 30,
      mass: 5,
      composition: comp,
      generation: 1,
      names: ['Bum'],
    });
    drainEvents(world);
    const delay = rules.lateElements.cosmicRays.delayMy * 1e6;
    step(world, rules, delay - 2000);
    expect(world.discovered[3]).toBeUndefined();
    step(world, rules, 1000);
    expect(world.discovered[3]).toBeUndefined();
    step(world, rules, 1000);
    for (const z of [3, 4, 5]) expect(world.discovered[z]?.factory).toBe('cosmic_rays');
    const events = drainEvents(world);
    expect(types(events)).toContain('cosmic_rays');
    expect(events.filter((e) => e.type === 'element_discovered').map((e) => e.z)).toEqual([
      3, 4, 5,
    ]);
    expect(world.discovered[3]?.year).toBe(delay);
  });

  it('solo se espera una tanda de rayos cósmicos a la vez', () => {
    const world = createWorld(rules);
    const e = {
      factory: 'supernova',
      x: 30,
      y: 30,
      mass: 5,
      composition: enrichedComposition(0),
      generation: 1,
      names: ['A'],
    };
    eject(world, rules, e);
    eject(world, rules, e);
    expect(world.late).toHaveLength(1);
  });

  it('un rocoso con uranio y torio fabrica los radiactivos 500 millones de años después', () => {
    const world = createWorld(rules);
    world.discovered[90] = { year: 0, factory: 'kilonova', names: [] };
    world.discovered[92] = { year: 0, factory: 'kilonova', names: [] };
    const { star } = sunWithPlanets(world, 0);
    const p = rocky(world, star, 1);
    p.elements.push(90, 92);
    updatePlanets(world, rules);
    expect(p.uraniumSince).toBe(world.year);
    const delay = rules.lateElements.decay.delayMy * 1e6;
    world.year += delay - 1;
    updatePlanets(world, rules);
    expect(p.radioactive).toBe(false);
    world.year += 1;
    updatePlanets(world, rules);
    expect(p.radioactive).toBe(true);
    const events = drainEvents(world);
    expect(types(events)).toContain('decay_elements');
    for (const z of [84, 85, 86, 87, 88, 89, 91]) {
      expect(world.discovered[z]?.factory).toBe('decay');
      expect(p.elements).toContain(z);
    }
    // Una sola vez por planeta.
    world.year += delay;
    updatePlanets(world, rules);
    expect(types(drainEvents(world))).not.toContain('decay_elements');
  });

  it('sin el interruptor de desintegración no hay radiactivos', () => {
    const r = withRules((x) => (x.laws.decay = false));
    const world = createWorld(r);
    const { star } = sunWithPlanets(world, 0);
    const p = rocky(world, star, 1);
    p.elements.push(90, 92);
    updatePlanets(world, r);
    world.year += r.lateElements.decay.delayMy * 2e6;
    updatePlanets(world, r);
    expect(p.radioactive).toBe(false);
  });

  it('los gigantes no se vuelven radiactivos', () => {
    const world = createWorld(rules);
    const { planets } = sunWithPlanets(world, 8);
    const giant = planets.find((p) => p.cls === 'giant')!;
    giant.elements.push(90, 92);
    updatePlanets(world, rules);
    world.year += rules.lateElements.decay.delayMy * 2e6;
    updatePlanets(world, rules);
    expect(giant.radioactive).toBe(false);
  });

  it('el tecnecio parpadea en la gigante roja y hay que tocarla a tiempo, una sola vez', () => {
    const world = createWorld(rules);
    const star = addStar(world, { mass: 1, x: 40, y: 30 }, rules);
    enterPhase(world, star, 'red_giant');
    drainEvents(world);
    const e = rules.lateElements.ephemeral;
    star.phaseSeconds = e.delaySeconds - 0.1;
    expect(ephemeralActive(star, rules)).toBe(false);
    touchBody(world, rules, star);
    expect(drainEvents(world)).toHaveLength(0);

    star.phaseSeconds = e.delaySeconds + e.seconds / 2;
    expect(ephemeralActive(star, rules)).toBe(true);
    touchBody(world, rules, star);
    const events = drainEvents(world);
    expect(events[0]).toMatchObject({ type: 'ephemeral_seen', z: 43 });
    expect(world.discovered[43]?.factory).toBe('ephemeral');
    expect(touchEphemeral(world, rules, star)).toBeNull();

    // La siguiente gigante roja enseña el prometio, que es el que falta.
    const other = addStar(world, { mass: 1, x: 10, y: 10 }, rules);
    other.phase = 'red_giant';
    other.phaseSeconds = e.delaySeconds + 0.1;
    expect(touchEphemeral(world, rules, other)).toBe(61);
  });

  it('pasado el parpadeo ya no cuenta', () => {
    const world = createWorld(rules);
    const star = addStar(world, { mass: 1, x: 40, y: 30 }, rules);
    star.phase = 'red_giant';
    const e = rules.lateElements.ephemeral;
    star.phaseSeconds = e.delaySeconds + e.seconds + 0.01;
    expect(touchEphemeral(world, rules, star)).toBeNull();
  });
});

describe('guardado con planetas', () => {
  it('los planetas, discos y sucesos pendientes se guardan y se recuperan', () => {
    const world = createWorld(rules, 3);
    const { star, planets } = sunWithPlanets(world, 4);
    namePlanet(world, planets[0]!, 'Tierrita');
    world.disks.push({ hostId: star.id, count: 2, seconds: 0.5 });
    world.late.push({ kind: 'cosmic_rays', year: 5e8, x: 1, y: 2, names: ['X'] });
    const tracker = { unlocked: [], seen: [], years: {} };
    const loaded = deserialize(serialize(world, tracker, 0), rules)!;
    expect(loaded.world.planets).toEqual(world.planets);
    expect(loaded.world.nextPlanetId).toBe(world.nextPlanetId);
    expect(loaded.world.disks).toEqual(world.disks);
    expect(loaded.world.late).toEqual(world.late);
  });

  it('una partida de la versión 1 (sin planetas) se migra y carga', () => {
    const world = createWorld(rules, 3);
    addStar(world, { mass: 1, x: 40, y: 30 }, rules);
    const tracker = { unlocked: [], seen: [], years: {} };
    const v2 = JSON.parse(serialize(world, tracker, 0)) as Record<string, unknown>;
    const w = v2.world as Record<string, unknown>;
    delete w.planets;
    delete w.nextPlanetId;
    delete w.disks;
    delete w.late;
    const v1 = JSON.stringify({ ...v2, version: 1 });
    const loaded = deserialize(v1, rules)!;
    expect(loaded).not.toBeNull();
    expect(loaded.world.bodies).toHaveLength(1);
    expect(loaded.world.planets).toEqual([]);
    expect(loaded.world.nextPlanetId).toBe(1);
  });
});
