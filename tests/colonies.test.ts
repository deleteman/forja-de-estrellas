// Colonias: la historia dice de dónde llegó la vida, las colonias de una civilización que ya
// coloniza aguantan el clima, un sistema sin presencia se pierde y colonizar da un aviso general.
import { describe, expect, it } from 'vitest';
import { rules } from '../src/rules/config';
import type { Rules } from '../src/rules/config';
import { COMPOSITION_LENGTH } from '../src/rules/groups';
import { stageIndex } from '../src/rules/life';
import { colonyNotice } from '../src/render/ui/lifeNotices';
import { SURFACE } from '../src/rules/surface';
import { isFertile, lifeLayer } from '../src/rules/surfaceLife';
import { planetSurface, surfaceLifeInput } from '../src/sim/surface';
import { historyText } from '../src/render/ui/planetHistory';
import type { Body } from '../src/sim/bodies';
import { createCiv, type Civ } from '../src/sim/civ';
import { claimTarget, colonize, tidySystems } from '../src/sim/expansion';
import { startLife, updateLife } from '../src/sim/life';
import { formPlanets, planetName, type Planet } from '../src/sim/planets';
import { addStar, createWorld, drainEvents, findBody, type World } from '../src/sim/world';

const ALL = [1, 6, 7, 8, 13, 14, 15, 16, 22, 26, 29, 47, 50, 57, 78, 79, 92];

function sun(world: World, x: number, y: number): Body {
  const c = new Array<number>(COMPOSITION_LENGTH).fill(0);
  c[0] = 70;
  return addStar(world, { mass: 1, x, y, composition: c }, rules);
}

function planetOf(world: World, star: Body, distance = 1): Planet {
  const p = formPlanets(world, rules, star, 1)[0]!;
  p.cls = 'rocky';
  p.type = 'ocean';
  p.distance = distance;
  p.heat = 0;
  p.bars = { iron: 0.2, rock: 0.5, water: 0.12, gases: 0.16, carbon: 0.02 };
  p.elements = [...ALL];
  return p;
}

/** Una civilización en su planeta natal, en la etapa que se pida. */
function civWorld(stage: string): { world: World; home: Body; p: Planet; civ: Civ } {
  const world = createWorld(rules, 3);
  const home = sun(world, 20, 20);
  const p = planetOf(world, home);
  startLife(world, p, home);
  const civ = createCiv(world, rules, p, home)!;
  civ.stage = stageIndex(stage, rules);
  p.life!.stage = civ.stage;
  drainEvents(world);
  return { world, home, p, civ };
}

function calm(): Rules {
  const r = structuredClone(rules);
  r.life.collapseChance = 0;
  r.life.atomSelfDestruct = 0;
  r.stars.flare.everyMyMin = 1e12;
  r.stars.flare.everyMyMax = 1e12;
  r.life.expansion.colonyEveryMy = 1e9;
  r.life.expansion.claimEveryMy = 1e9;
  return r;
}

describe('la historia dice de dónde llegó la vida', () => {
  it('un texto por origen; la colonia lleva el nombre de quien la pone', () => {
    const text = (value: string, who?: string) =>
      historyText({ year: 0, kind: 'life', value, who });
    expect(text('natural')).toBe('aparece la vida');
    expect(text('seeded')).toBe('le siembran vida');
    expect(text('colony', 'Tarvi')).toBe('llega una colonia de Tarvi');
    expect(text('panspermia')).toBe('llega vida de otro planeta (panspermia)');
    expect(text('debris')).toBe('vida en los escombros de un choque');
  });

  it('colonizar apunta la colonia con el nombre de la civilización', () => {
    const { world, home, civ } = civWorld('space');
    const other = planetOf(world, home, 3);
    colonize(world, civ, other, home, 'planet');
    expect(historyText(other.history.at(-1)!)).toBe(`llega una colonia de ${civ.name}`);
  });
});

describe('las colonias aguantan el clima', () => {
  it('una colonia espacial en un planeta de lava sigue viva (si no pasa de domeMaxK)', () => {
    const { world, home, civ } = civWorld('space');
    const hot = planetOf(world, home, 0.4);
    hot.type = 'lava';
    colonize(world, civ, hot, home, 'planet');
    world.year += 1e6;
    updateLife(world, calm(), 1e6);
    expect(hot.life?.civId).toBe(civ.id);
  });

  it('la vida que aún no coloniza muere si el planeta deja de ser habitable', () => {
    const { world, p } = civWorld('tribes');
    p.type = 'lava';
    p.distance = 0.05;
    world.year += 1e6;
    updateLife(world, calm(), 1e6);
    expect(p.life).toBeNull();
    expect(p.history.some((h) => h.kind === 'extinct')).toBe(true);
  });

  it('la edad desde la que aguantan el clima sale de rules.json', () => {
    expect(rules.life.abilities.surviveClimate).toBe('space');
  });
});

describe('un sistema sin presencia se pierde', () => {
  it('sin planetas suyos ni vida que proteger, deja de ser suyo (civ_abandoned)', () => {
    const { world, civ } = civWorld('interstellar');
    const far = sun(world, 40, 20);
    const colony = planetOf(world, far);
    colonize(world, civ, colony, far, 'system');
    tidySystems(world, civ);
    expect(civ.systems).toContain(far.id);
    colony.life = null;
    drainEvents(world);
    tidySystems(world, civ);
    expect(civ.systems).not.toContain(far.id);
    expect(drainEvents(world).find((e) => e.type === 'civ_abandoned')).toMatchObject({
      civId: civ.id,
      starId: far.id,
    });
  });

  it('el sistema reclamado por su vida propia se conserva mientras esa vida siga', () => {
    const { world, civ } = civWorld('interstellar');
    const far = sun(world, 40, 20);
    const native = planetOf(world, far);
    startLife(world, native, far);
    civ.systems.push(far.id);
    tidySystems(world, civ);
    expect(civ.systems).toContain(far.id);
    native.life = null;
    tidySystems(world, civ);
    expect(civ.systems).not.toContain(far.id);
  });

  it('el sistema natal se queda mientras tenga su planeta', () => {
    const { world, home, civ } = civWorld('interstellar');
    tidySystems(world, civ);
    expect(civ.systems).toEqual([home.id]);
  });
});

describe('aviso general al colonizar', () => {
  it('«Civilización X del sistema Y ha colonizado el planeta O del sistema G»', () => {
    const { world, home, civ } = civWorld('interstellar');
    home.name = 'Sol';
    const far = sun(world, 40, 20);
    far.name = 'Vega';
    const colony = planetOf(world, far);
    colonize(world, civ, colony, far, 'system');
    const e = drainEvents(world).find((x) => x.type === 'civ_claimed')!;
    expect(colonyNotice(world, e)).toBe(
      `Civilización ${civ.name} del sistema Sol ha colonizado el planeta ${planetName(colony)} del sistema Vega`,
    );
  });

  it('reclamar sin colonizar (vida propia) no da este aviso', () => {
    const { world } = civWorld('interstellar');
    expect(
      colonyNotice(world, { type: 'civ_claimed', year: 0, civId: 1, planetId: null, starId: 1 }),
    ).toBeNull();
  });
});

describe('las colonias se ven en la superficie', () => {
  it('en un planeta sin tierra fértil, la colonia con cúpulas funda sus ciudades igual', () => {
    const { world, home, civ } = civWorld('interstellar');
    const hot = planetOf(world, home, 0.05);
    hot.type = 'lava';
    hot.bars = { iron: 0.3, rock: 0.6, water: 0, gases: 0.08, carbon: 0.02 };
    colonize(world, civ, hot, home, 'planet');
    const map = planetSurface(world, rules, hot, home)!;
    expect(map.biome.some((_, k) => isFertile(map, k, SURFACE.biomes))).toBe(false);
    const input = surfaceLifeInput(world, rules, hot);
    expect(input.peoples[0]).toMatchObject({ civId: civ.id, domed: true });
    expect(input.peoples[0]!.cities).toBeGreaterThan(0);
    const layer = lifeLayer(map, input, rules.surface);
    expect(layer.cities.length).toBeGreaterThan(0);
    expect(layer.cities[0]).toMatchObject({ civId: civ.id, capital: true });
    // Sin cúpulas, en ese mismo planeta no habría dónde.
    const bare = { ...input, peoples: input.peoples.map((pp) => ({ ...pp, domed: false })) };
    expect(lifeLayer(map, bare, rules.surface).cities).toEqual([]);
  });

  it('con tierra fértil, la capital sigue yendo a la fértil', () => {
    const { world, p, civ } = civWorld('interstellar');
    const map = planetSurface(world, rules, p, findBody(world, p.hostId)!)!;
    const layer = lifeLayer(map, surfaceLifeInput(world, rules, p), rules.surface);
    const capital = layer.cities.find((c) => c.civId === civ.id && c.capital)!;
    expect(isFertile(map, capital.tile, SURFACE.biomes)).toBe(true);
  });
});

describe('qué sistemas reclama una interestelar', () => {
  function claimWorld() {
    const r = calm();
    r.life.expansion.claimEveryMy = 10;
    r.life.expansion.colonyEveryMy = 1e9;
    const { world, home, civ } = civWorld('interstellar');
    const far = sun(world, 28, 20);
    return { r, world, home, civ, far };
  }

  it('reclama un sistema cuyo único planeta es hostil (lava): pone una colonia en cúpulas', () => {
    const { r, world, civ, far } = claimWorld();
    // Caliente (lava) pero sin pasar de life.exodus.domeMaxK: las cúpulas aguantan.
    const lava = planetOf(world, far, 0.2);
    lava.type = 'lava';
    expect(claimTarget(world, far, r)).toBe(lava);
    // Le toca a los 10 millones de años y la nave tarda lo que dice shipCellsPerMy.
    for (let i = 0; i < 4; i++) {
      world.year += 20e6;
      updateLife(world, r, 20e6);
    }
    expect(civ.systems).toContain(far.id);
    expect(lava.life?.civId).toBe(civ.id);
    expect(lava.life?.origin).toBe('colony');
  });

  it('prefiere el planeta habitable al hostil, y el hostil a la vida propia', () => {
    const { world, far } = claimWorld();
    const native = planetOf(world, far, 1.2);
    startLife(world, native, far);
    // Solo planetas: las lunas vacías van entre el hostil y la vida propia (moonColonies.test.ts).
    world.moons = [];
    expect(claimTarget(world, far, rules)).toBe(native);
    const lava = planetOf(world, far, 0.2);
    lava.type = 'lava';
    expect(claimTarget(world, far, rules)).toBe(lava);
    const ocean = planetOf(world, far, 1);
    expect(claimTarget(world, far, rules)).toBe(ocean);
  });

  it('no reclama un sistema sin nada que colonizar: solo gigantes gaseosos', () => {
    const { world, far } = claimWorld();
    const gas = planetOf(world, far, 5);
    gas.type = 'gas_giant';
    expect(rules.life.expansion.colonyTypes).not.toContain('gas_giant');
    // Sin lunas: una luna vacía sí se reclamaría (moonColonies.test.ts).
    world.moons = [];
    expect(claimTarget(world, far, rules)).toBeNull();
  });

  it('los planetas radiactivos no cuentan', () => {
    const { world, far } = claimWorld();
    const p = planetOf(world, far, 1);
    p.fallout = world.year + 1e9;
    world.moons = [];
    expect(claimTarget(world, far, rules)).toBeNull();
  });

  it('una colonia sirve para saltar más lejos: desde ella llega al siguiente sistema', () => {
    const { r, world, civ, far } = claimWorld();
    const next = sun(world, 28 + 14, 20);
    const a = planetOf(world, far, 0.2);
    a.type = 'iron';
    const b = planetOf(world, next, 3);
    b.type = 'snowball';
    for (let i = 0; i < 10; i++) {
      world.year += 10e6;
      updateLife(world, r, 10e6);
    }
    expect(civ.systems).toEqual(expect.arrayContaining([far.id, next.id]));
    expect(b.life?.civId).toBe(civ.id);
  });
});
