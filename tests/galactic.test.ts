// Etapa Galáctica (fase 8, src/sim/galactic/): no llega sin sus sistemas ni sus elementos; tiene
// flota (varias naves y más rápidas); aparta su estrella de un peligro, enciende estrellas, forma
// planetas con polvo y recicla planetas sin vida, siempre con las funciones de los poderes.
import { describe, expect, it } from 'vitest';
import achievementsJson from '../data/achievements.json';
import tilesetJson from '../data/tileset.json';
import { AchievementTracker, type AchievementDef } from '../src/achievements/tracker';
import { DOME_SHAPE, beaconAlphas, cityShape } from '../src/render/surface/cities';
import type { SimEvent } from '../src/sim/events';
import { PALETTE } from '../src/render/pixi/assets/Palette';
import { TILESET } from '../src/render/pixi/assets/Tileset';
import { tileLooks } from '../src/render/pixi/surface/tileLooks';
import { sceneOf } from '../src/render/surfaceScene';
import { rules } from '../src/rules/config';
import type { Rules } from '../src/rules/config';
import { COMPOSITION_LENGTH } from '../src/rules/groups';
import { checkAdvance, stageIndex } from '../src/rules/life';
import { withLaws } from '../src/rules/laws';
import { journalText } from '../src/journal/text';
import { lifeLines } from '../src/render/ui/planetSheet';
import { EFFECT_TABLE } from '../src/render/fx/registry';
import { routeStyle } from '../src/render/civLayer';
import { STAGE_LOOKS, stageLookAt } from '../src/rules/surfaceLife';
import { displayName, type Body } from '../src/sim/bodies';
import { createCiv, type Civ } from '../src/sim/civ';
import { updateExpansion } from '../src/sim/expansion';
import { GALACTIC_ABILITIES, updateGalactic } from '../src/sim/galactic/registry';
import { shieldStar } from '../src/sim/galactic/shieldStar';
import { gasAt, igniteStar } from '../src/sim/galactic/igniteStar';
import { formPlanet } from '../src/sim/galactic/formPlanet';
import { recyclePlanet } from '../src/sim/galactic/recyclePlanet';
import { addGasAt, forEachInCircle, totalGas } from '../src/sim/gas';
import { placeBlackHole, pushImpulse } from '../src/sim/godPowers';
import { startLife } from '../src/sim/life';
import { lifeStatus } from '../src/sim/lifeState';
import { formPlanets, planetsOf, reclassify, type Planet } from '../src/sim/planets';
import { fleetOf, shipYears, shipsOf } from '../src/sim/ships';
import { addStar, createWorld, drainEvents, type World } from '../src/sim/world';

const ALL_NEEDED = [1, 6, 7, 8, 13, 14, 15, 16, 22, 26, 29, 47, 50, 57, 78, 79, 92];
const big = withLaws(rules, { ...rules.laws, mapSize: 2 });
const GALACTIC = stageIndex('galactic', big);
const HYDROGEN = Array.from({ length: COMPOSITION_LENGTH }, (_, i) => (i === 0 ? 1 : 0));

function calm(): Rules {
  const r = structuredClone(big);
  r.life.collapseChance = 0;
  r.life.atomSelfDestruct = 0;
  r.life.expansion.colonyEveryMy = 1e9;
  r.life.personalities = r.life.personalities.map((k) => ({ ...k, expansionPace: 1 }));
  return r;
}

function star(world: World, x: number, y: number, mass = 1): Body {
  const composition = new Array<number>(COMPOSITION_LENGTH).fill(0);
  composition[0] = 70;
  composition[3] = 2;
  composition[4] = 2;
  return addStar(world, { mass, x, y, composition }, big);
}

function planet(world: World, host: Body): Planet {
  const p = formPlanets(world, big, host, 1)[0]!;
  p.cls = 'rocky';
  p.distance = 1;
  p.bars = { iron: 0.2, rock: 0.4, water: 0.3, gases: 0.05, carbon: 0.05 };
  p.elements = [...ALL_NEEDED];
  reclassify(world, big, p, host);
  drainEvents(world);
  return p;
}

function civAt(world: World, host: Body, stage = GALACTIC): Civ {
  const p = planet(world, host);
  startLife(world, p, host);
  const civ = createCiv(world, big, p, host)!;
  civ.race = 'human';
  civ.stage = stage;
  civ.stageYears = -1e12;
  p.life!.stage = stage;
  civ.claimYears = 0;
  drainEvents(world);
  return civ;
}

/** Gas de sobra en un círculo (densidad `d` en cada celda). */
function cloud(world: World, x: number, y: number, r: number, d: number): void {
  forEachInCircle(world.gas, x, y, r, (i) => addGasAt(world.gas, i, d, HYDROGEN));
}

describe('llegar a Galáctica', () => {
  const interstellar = stageIndex('interstellar', big);
  const elements = [...ALL_NEEDED, 90];
  const done = 1e9;

  it('es la etapa siguiente a Interestelar, que ya no es para siempre', () => {
    expect(GALACTIC).toBe(interstellar + 1);
    expect(big.life.stages[interstellar]!.durationMy).toBeGreaterThan(0);
    expect(big.life.stages[GALACTIC]!.durationMy).toBeNull();
  });

  it('sin los sistemas no llega, y dice cuántos le faltan', () => {
    const min = big.life.stages[GALACTIC]!.minSystems!;
    const short = checkAdvance(interstellar, done, done, elements, big, min - 1);
    expect(short.ok).toBe(false);
    expect(short.missingSystems).toBe(1);
    expect(checkAdvance(interstellar, done, done, elements, big, min).ok).toBe(true);
  });

  it('sin oro o sin torio no llega aunque tenga los sistemas', () => {
    const min = big.life.stages[GALACTIC]!.minSystems!;
    const noTh = checkAdvance(interstellar, done, done, ALL_NEEDED, big, min);
    expect(noTh.ok).toBe(false);
    expect(noTh.missing).toEqual([90]);
  });

  it('la ficha lo dice: «atascada: faltan N sistemas»', () => {
    const world = createWorld(big, 1);
    const home = star(world, 100, 100);
    const civ = civAt(world, home, interstellar);
    civ.stuck = true;
    civ.missingSystems = 3;
    const p = world.planets.find((q) => q.life?.civId === civ.id)!;
    expect(lifeLines(lifeStatus(world, big, p)).stuck).toBe('atascada: faltan 3 sistemas');
  });
});

describe('flota', () => {
  it('varias naves a la vez, más rápidas, cada una a un destino distinto', () => {
    const r = calm();
    const world = createWorld(big, 1);
    const civ = civAt(world, star(world, 100, 100));
    for (const [x, y] of [
      [140, 100],
      [100, 150],
      [60, 60],
      [200, 200],
    ] as const) {
      planet(world, star(world, x, y));
    }
    const fleet = fleetOf(civ, r);
    expect(fleet.ships).toBeGreaterThan(1);
    expect(fleet.shipCellsPerMy).toBeGreaterThan(r.life.expansion.shipCellsPerMy);
    for (let i = 0; i < 10; i++) {
      civ.claimYears = 1e15;
      updateExpansion(world, r, 1);
    }
    const ships = shipsOf(world, civ);
    expect(ships).toHaveLength(fleet.ships);
    expect(new Set(ships.map((s) => s.toId)).size).toBe(fleet.ships);
    expect(shipYears(100, r, civ)).toBeLessThan(shipYears(100, r));
  });

  it('una interestelar sigue con una sola nave', () => {
    const civ = { stage: stageIndex('interstellar', big) } as Civ;
    expect(fleetOf(civ, big).ships).toBe(1);
  });

  it('sus rutas se ven más gruesas y brillantes', () => {
    const g = routeStyle({ stage: GALACTIC } as Civ, big);
    const i = routeStyle({ stage: GALACTIC - 1 } as Civ, big);
    expect(g.size).toBeGreaterThan(i.size);
    expect(g.alpha).toBeGreaterThan(i.alpha);
  });
});

describe('habilidades', () => {
  it('aparta su estrella de un agujero negro con el mismo empujón que el poder Empujar', () => {
    const world = createWorld(big, 1);
    const home = star(world, 200, 200);
    const civ = civAt(world, home);
    const hole = placeBlackHole(world, big, 192, 200);
    drainEvents(world);
    const cells = big.life.galactic.shield.pushCells;
    const [ix] = pushImpulse(home, cells, 0, big);
    expect(shieldStar.act(world, big, civ)).toBe(true);
    expect(home.vx).toBeCloseTo(ix, 12);
    expect(home.vy).toBeCloseTo(0, 12);
    const e = drainEvents(world).find((x) => x.type === 'galactic_shield')!;
    expect(e).toMatchObject({ civId: civ.id, starId: home.id, dangerId: hole.id });
    expect(journalText(e, big, world)).toBe(
      `${civ.name} aparta ${displayName(home)} de ${displayName(hole)}`,
    );
  });

  it('sin peligro cerca no empuja nada', () => {
    const world = createWorld(big, 1);
    const home = star(world, 200, 200);
    const civ = civAt(world, home);
    placeBlackHole(world, big, 200 + big.life.galactic.shield.dangerCells + 2, 200);
    expect(shieldStar.act(world, big, civ)).toBe(false);
    expect(home.vx).toBe(0);
  });

  it('enciende una estrella con el gas de su sistema, como Comprimir', () => {
    const world = createWorld(big, 1);
    const home = star(world, 200, 200);
    const civ = civAt(world, home);
    cloud(world, 207, 200, 3, 3);
    const before = world.bodies.length;
    const solar = gasAt(world, big, 207.5, 200.5);
    expect(igniteStar.act(world, big, civ)).toBe(true);
    expect(world.bodies.length).toBe(before + 1);
    const events = drainEvents(world);
    const e = events.find((x) => x.type === 'galactic_ignite')!;
    const born = world.bodies.find((b) => b.id === e.starId)!;
    expect(born.mass).toBeGreaterThan(0);
    expect(born.mass).toBeLessThanOrEqual(solar + 1e-9);
    expect(events.some((x) => x.type === 'star_born')).toBe(true);
  });

  it('sin gas bastante no enciende nada', () => {
    const world = createWorld(big, 1);
    const home = star(world, 200, 200);
    const civ = civAt(world, home);
    cloud(world, 207, 200, 1, 0.05);
    expect(igniteStar.act(world, big, civ)).toBe(false);
  });

  it('forma un planeta con el polvo de su sistema y lo gasta', () => {
    const world = createWorld(big, 1);
    const home = star(world, 200, 200);
    const civ = civAt(world, home);
    const n = planetsOf(world, home.id).length;
    expect(formPlanet.act(world, big, civ)).toBe(false); // sin polvo
    cloud(world, 200, 200, big.life.galactic.formPlanet.radiusCells, 2);
    const gas = totalGas(world.gas);
    expect(formPlanet.act(world, big, civ)).toBe(true);
    expect(planetsOf(world, home.id).length).toBe(n + 1);
    expect(totalGas(world.gas)).toBeLessThan(gas);
    const events = drainEvents(world);
    expect(events.some((x) => x.type === 'planet_born')).toBe(true);
    expect(events.some((x) => x.type === 'galactic_planet')).toBe(true);
  });

  it('recicla un gigante sin vida en otro planeta, pero nunca uno con vida', () => {
    const world = createWorld(big, 1);
    const home = star(world, 200, 200);
    const civ = civAt(world, home);
    // Su planeta natal ya tiene vida; el otro es un gigante vacío, que no puede colonizar.
    const giant = formPlanets(world, big, home, 1)[0]!;
    giant.type = 'gas_giant';
    drainEvents(world);
    expect(recyclePlanet.act(world, big, civ)).toBe(true);
    expect(world.planets.includes(giant)).toBe(false);
    const events = drainEvents(world);
    expect(events.find((x) => x.type === 'planet_destroyed')).toMatchObject({ cause: 'recycled' });
    expect(events.some((x) => x.type === 'galactic_recycle')).toBe(true);
  });

  it('nunca recicla un planeta con vida, aunque sea de microbios', () => {
    const world = createWorld(big, 1);
    const home = star(world, 200, 200);
    const civ = civAt(world, home);
    const giant = formPlanets(world, big, home, 1)[0]!;
    expect(giant).toBeDefined();
    giant.type = 'gas_giant';
    startLife(world, giant, home);
    expect(giant.life).not.toBeNull();
    drainEvents(world);
    expect(recyclePlanet.act(world, big, civ)).toBe(false);
    expect(world.planets.includes(giant)).toBe(true);
  });

  it('con un planeta libre que colonizar no recicla nada', () => {
    const world = createWorld(big, 1);
    const home = star(world, 200, 200);
    const civ = civAt(world, home);
    const giant = formPlanets(world, big, home, 1)[0]!;
    giant.type = 'gas_giant';
    planet(world, home); // rocoso y vacío
    expect(recyclePlanet.act(world, big, civ)).toBe(false);
  });

  it('cada everyMy, y solo la galáctica', () => {
    const world = createWorld(big, 1);
    const home = star(world, 200, 200);
    civAt(world, home);
    const other = civAt(world, star(world, 300, 300), GALACTIC - 1);
    const otherStar = world.bodies.find((b) => b.id === other.systems[0])!;
    placeBlackHole(world, big, 194, 200);
    placeBlackHole(world, big, 294, 300);
    const every = big.life.galactic.everyMy * 1e6 * 2; // de sobra con cualquier ritmo
    updateGalactic(world, big, 1);
    expect(home.vx).toBe(0);
    updateGalactic(world, big, every);
    expect(home.vx).toBeGreaterThan(0);
    expect(otherStar.vx).toBe(0);
  });

  it('cada habilidad tiene su clave en life.abilities, desde la Galáctica', () => {
    for (const a of GALACTIC_ABILITIES) expect(big.life.abilities[a.ability]).toBe('galactic');
  });
});

describe('se ve y se cuenta', () => {
  it('sus ciudades se ven al menos como las de una interestelar (surface.json aún no la tiene)', () => {
    const look = stageLookAt(big.life.stages, GALACTIC);
    expect(look).not.toBeNull();
    expect(look).toBe(STAGE_LOOKS.galactic ?? STAGE_LOOKS.interstellar);
  });

  it('cada acción tiene su efecto en el mapa', () => {
    for (const ev of ['galactic_shield', 'galactic_ignite', 'galactic_planet', 'galactic_recycle']) {
      expect(EFFECT_TABLE.has(ev)).toBe(true);
    }
  });

  it('el diario cuenta el reciclaje, con el planeta nuevo o sin él', () => {
    const world = createWorld(big, 1);
    const base = { type: 'galactic_recycle', name: 'Ux', old: 'Gor', star: 'Sol', year: 0, x: 0, y: 0 };
    expect(journalText({ ...base, planet: 'Nia' } as never, big, world)).toBe(
      'Ux deshace Gor en polvo y forma Nia (Sol)',
    );
    expect(journalText({ ...base, planet: null } as never, big, world)).toBe(
      'Ux deshace Gor en polvo (Sol)',
    );
  });
});

describe('logros galácticos', () => {
  const defs = achievementsJson as unknown as AchievementDef[];
  const ev = (type: string, extra: Record<string, unknown> = {}): SimEvent =>
    ({ type, year: 0, x: 0, y: 0, ...extra }) as SimEvent;
  function unlocked(events: SimEvent[]): string[] {
    const t = new AchievementTracker(defs, { count: () => 0, state: () => 0 });
    for (const e of events) t.onEvent(e);
    t.check();
    return t.unlockedList.map((u) => u.def.id);
  }

  it.each([
    ['imperio_galactico', ev('civ_stage', { stage: 'galactic' })],
    ['escudo_estelar', ev('galactic_shield')],
    ['jardineros_de_estrellas', ev('galactic_ignite')],
    ['forjadores_de_mundos', ev('galactic_planet')],
    ['nada_se_pierde', ev('galactic_recycle')],
  ])('%s', (id, e) => {
    expect(unlocked([e])).toContain(id);
  });

  it('llegar a Interestelar no da el de Galáctica', () => {
    expect(unlocked([ev('civ_stage', { stage: 'interstellar' })])).not.toContain(
      'imperio_galactico',
    );
  });
});

describe('ciudades galácticas', () => {
  it('con tiles: sprites que no usa ninguna otra etapa', () => {
    const cities = (tilesetJson as { cities: Record<string, string[]> }).cities;
    const mine = cities.galactic!;
    expect(mine.length).toBeGreaterThan(0);
    const others = Object.entries(cities)
      .filter(([k]) => k !== 'galactic')
      .flatMap(([, v]) => v);
    for (const ref of mine) expect(others).not.toContain(ref);
  });

  it('con tiles, en el planeta: cada ciudad galáctica lleva uno de sus sprites', () => {
    const world = createWorld(big, 1);
    const home = star(world, 200, 200);
    const civ = civAt(world, home);
    civ.stageYears = 1e12;
    const p = world.planets.find((q) => q.life?.civId === civ.id)!;
    p.life!.stageYears = 1e12;
    const scene = sceneOf(world, big, p)!;
    const looks = tileLooks({
      scene,
      seed: world.mapSeed,
      planetId: p.id,
      tileset: TILESET,
      palette: PALETTE,
      surface: big.surface,
    });
    const towns = [...scene.decor.urban.keys()].filter((k) => scene.decor.urban[k]);
    expect(towns.length).toBeGreaterThan(0);
    for (const k of towns) {
      expect(['star_system', 'starburst']).toContain(looks.props[looks.prop[k]!]);
    }
  });

  it('sin tiles: la ciudad bajo la cúpula, y las demás etapas no cambian', () => {
    const look = stageLookAt(big.life.stages, GALACTIC);
    expect(look?.dome).toBe(true);
    expect(cityShape(7, look)).toBe(DOME_SHAPE);
    const before = stageLookAt(big.life.stages, GALACTIC - 1);
    expect(cityShape(6, before)).not.toBe(DOME_SHAPE);
  });

  it('su baliza late: una onda de luz que sube por la columna', () => {
    const look = stageLookAt(big.life.stages, GALACTIC)!;
    expect(look.beacon).toBeTruthy();
    const a = beaconAlphas(0, 0);
    const b = beaconAlphas(0.4, 0);
    expect(a).not.toEqual(b);
    for (const v of [...a, ...b]) {
      expect(v).toBeGreaterThan(0);
      expect(v).toBeLessThanOrEqual(1);
    }
    // El punto más brillante sube con el tiempo.
    const top = (xs: number[]) => xs.indexOf(Math.max(...xs));
    expect(top(b)).toBeGreaterThan(top(a));
  });
});
