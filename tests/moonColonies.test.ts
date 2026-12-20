// Colonización de lunas (fase 10, anexo 1 § 2): una Espacial coloniza primero las lunas de su
// planeta natal y luego las heladas de los gigantes; en una luna con océano bajo el hielo pone una
// base sobre el hielo que deja la vida de debajo y la sondea a los 20 M años. Al reclamar un
// sistema sin planetas que colonizar, la nave va a una luna.
import { describe, expect, it } from 'vitest';
import { rules } from '../src/rules/config';
import type { Rules } from '../src/rules/config';
import { COMPOSITION_LENGTH } from '../src/rules/groups';
import { stageIndex } from '../src/rules/life';
import { MOONS, baseProbeYear } from '../src/rules/moons';
import { BASE_DOT, paintMoons, type PlacedMoon } from '../src/render/moonView';
import type { Painter } from '../src/render/painter';
import { hazardNotes } from '../src/render/ui/hazardText';
import { colonyNotice } from '../src/render/ui/lifeNotices';
import { historyText } from '../src/render/ui/planetHistory';
import { diaryTarget } from '../src/render/screens/diaryTarget';
import { journalText } from '../src/journal/text';
import { planetName } from '../src/sim/planets';
import type { Body } from '../src/sim/bodies';
import { createCiv } from '../src/sim/civ';
import { claimTarget, updateExpansion } from '../src/sim/expansion';
import { startLife } from '../src/sim/life';
import { icyMoonsOf, moonTargets, updateBases } from '../src/sim/moonColonies';
import { moonBody } from '../src/sim/moons';
import { formPlanets, type Planet } from '../src/sim/planets';
import { addStar, createWorld, drainEvents, type World } from '../src/sim/world';

const ALL = [1, 6, 7, 8, 13, 14, 15, 16, 22, 26, 29, 47, 50, 57, 78, 79, 92];

function sun(world: World, x: number, y: number): Body {
  const c = new Array<number>(COMPOSITION_LENGTH).fill(0);
  c[0] = 70;
  return addStar(world, { mass: 1, x, y, composition: c }, rules);
}

function planet(world: World, star: Body, cls: 'rocky' | 'giant', type: string, au: number) {
  const p = formPlanets(world, rules, star, 1)[0]!;
  p.cls = cls;
  p.type = type;
  p.distance = au;
  p.heat = 0;
  p.bars = { iron: 0.2, rock: 0.5, water: 0.12, gases: 0.16, carbon: 0.02 };
  p.elements = [...ALL];
  return p;
}

/** Una luna del tipo `type` en la órbita `orbit` de `host`. */
function moon(world: World, host: Planet, type: string, orbit: number, big = false): Planet {
  const m = moonBody(
    host,
    {
      orbit,
      angle: 0,
      tide: 'none',
      ocean: type === 'under_ice_ocean',
      mass: 0.01,
      bars: { iron: 0.2, rock: 0.3, water: 0.4, gases: 0.05, carbon: 0.05 },
    },
    world.nextMoonId++,
    world.year,
    big,
  );
  m.type = type;
  m.moon!.giant = host.cls === 'giant';
  world.moons.push(m);
  return m;
}

/** Sin azar que estorbe y una colonia en cada comprobación. */
function calm(): Rules {
  const r = structuredClone(rules);
  r.life.collapseChance = 0;
  r.life.atomSelfDestruct = 0;
  r.life.expansion.colonyEveryMy = 1;
  r.life.expansion.claimEveryMy = 1e9;
  return r;
}

/** Una Espacial en su planeta natal (con luna grande y rocosa) y un gigante con dos lunas heladas. */
function spaceWorld() {
  const world = createWorld(rules, 3);
  const star = sun(world, 20, 20);
  const home = planet(world, star, 'rocky', 'ocean', 1);
  const giant = planet(world, star, 'giant', 'gas_giant', 5);
  // Nada más que colonizar entre los planetas: así se ve el orden de las lunas.
  world.planets = [home, giant];
  world.moons = [];
  const rocky = moon(world, home, 'rocky_moon', 8);
  const big = moon(world, home, 'big_moon', 12, true);
  const icy = moon(world, giant, 'icy_moon', 6);
  const ocean = moon(world, giant, 'under_ice_ocean', 4);
  startLife(world, home, star);
  const civ = createCiv(world, rules, home, star)!;
  // Humana: su esperanza de vida no cambia el ritmo de la expansión (rules/civs.ts).
  civ.race = 'human';
  civ.stage = stageIndex('space', rules);
  home.life!.stage = civ.stage;
  drainEvents(world);
  return { world, star, home, giant, rocky, big, icy, ocean, civ };
}

describe('reglas puras', () => {
  it('la base sondea a los colony.probeMy M años', () => {
    expect(MOONS.colony.probeMy).toBe(20);
    expect(baseProbeYear(1e9)).toBe(1e9 + 20e6);
    expect(MOONS.colony.baseTypes).toContain('under_ice_ocean');
  });
});

describe('orden de colonización', () => {
  it('primero las lunas del planeta natal (la grande antes) y luego las heladas de los gigantes', () => {
    const { world, big, rocky, ocean, icy, civ } = spaceWorld();
    expect(moonTargets(world, rules, civ).map((m) => m.id)).toEqual([
      big.id,
      rocky.id,
      ocean.id,
      icy.id,
    ]);
  });

  it('cada comprobación pone una: grande, rocosa, base en la de océano, helada', () => {
    const { world, big, rocky, ocean, icy, civ } = spaceWorld();
    const r = calm();
    const step = () => {
      civ.colonyYears = 2e6;
      updateExpansion(world, r, 1);
    };
    step();
    expect(big.life?.civId).toBe(civ.id);
    expect(rocky.life).toBeNull();
    step();
    expect(rocky.life?.civId).toBe(civ.id);
    step();
    expect(ocean.moon?.base?.civId).toBe(civ.id);
    step();
    expect(icy.life?.civId).toBe(civ.id);
    expect(icyMoonsOf(world, civ, icy.hostId)).toBe(2);
    expect(moonTargets(world, rules, civ)).toEqual([]);
  });

  it('una Espacial sin lunas sigue colonizando planetas', () => {
    const { world, home, civ } = spaceWorld();
    world.moons = [];
    const empty: Planet = {
      ...structuredClone(home),
      id: 900,
      type: 'rocky',
      distance: 1.4,
      life: null,
    };
    world.planets.push(empty);
    civ.colonyYears = 2e6;
    updateExpansion(world, calm(), 1);
    expect(empty.life?.civId).toBe(civ.id);
  });
});

describe('base sobre el hielo', () => {
  function withBase() {
    const s = spaceWorld();
    // La vida de debajo, propia (sin civilización).
    startLife(s.world, s.ocean, s.star);
    s.ocean.life!.stage = stageIndex('complex', rules);
    s.world.moons = [s.ocean];
    s.civ.colonyYears = 2e6;
    updateExpansion(s.world, calm(), 1);
    return s;
  }

  it('deja la vida de debajo como estaba y se ve: historia, aviso, ficha y punto', () => {
    const { world, ocean, civ } = withBase();
    expect(ocean.moon?.base).toEqual({ civId: civ.id, since: world.year });
    expect(ocean.life?.civId).toBeNull();
    expect(ocean.life?.stage).toBe(stageIndex('complex', rules));
    const last = ocean.history.at(-1)!;
    expect(historyText(last)).toBe(`${civ.name} pone una base sobre el hielo`);
    const claimed = drainEvents(world).find((e) => e.type === 'civ_claimed')!;
    expect(claimed.how).toBe('base');
    expect(colonyNotice(world, claimed)).toContain('ha puesto una base sobre el hielo de la luna');
    expect(hazardNotes(world, rules, ocean)).toContain(`Base de ${civ.name}: sondeo en 20 M años`);

    const rects: string[] = [];
    const painter = {
      rect: (_x: number, _y: number, _w: number, _h: number, c: string) => rects.push(c),
    } as unknown as Painter;
    const placed = { moon: ocean, x: 50, y: 50, px: 2, ring: 10 } as unknown as PlacedMoon;
    paintMoons(painter, [placed], 40, 40, 1, null);
    expect(rects).toContain(BASE_DOT);
  });

  it('a los 20 M años sondea el océano y cuenta lo que vive debajo', () => {
    const { world, ocean, civ, giant } = withBase();
    drainEvents(world);
    world.year += 19e6;
    updateBases(world, rules);
    expect(drainEvents(world).some((e) => e.type === 'moon_probed')).toBe(false);
    world.year += 1e6;
    updateBases(world, rules);
    const events = drainEvents(world);
    const probed = events.find((e) => e.type === 'moon_probed')!;
    expect(probed.stage).toBe('complex');
    expect(probed.civ).toBe(civ.name);
    // El diario lo cuenta y lleva a la luna, no a su planeta.
    expect(journalText(probed, rules, world)).toBe(
      `La base de ${civ.name} sondea el océano bajo el hielo de ${planetName(ocean)} (${planetName(giant)}) y encuentra vida: Vida compleja`,
    );
    expect(diaryTarget(world, probed)).toMatchObject({ kind: 'planet', planetId: ocean.id });
    expect(ocean.moon?.oceanFound).toBe(true);
    expect(ocean.moon?.base?.probed).toBe(true);
    expect(historyText(ocean.history.at(-1)!)).toBe(
      `${civ.name} sondea el océano: hay vida compleja`,
    );
    expect(hazardNotes(world, rules, ocean)).toContain(`Base de ${civ.name}: océano sondeado`);
    // Solo una vez.
    world.year += 50e6;
    updateBases(world, rules);
    expect(drainEvents(world).some((e) => e.type === 'moon_probed')).toBe(false);
  });

  it('sin vida debajo, el sondeo dice que no hay', () => {
    const { world, ocean, civ } = withBase();
    ocean.life = null;
    world.year += 20e6;
    updateBases(world, rules);
    const probed = drainEvents(world).find((e) => e.type === 'moon_probed')!;
    expect(journalText(probed, rules, world)).toMatch(/: no hay vida$/);
    expect(historyText(ocean.history.at(-1)!)).toBe(`${civ.name} sondea el océano: no hay vida`);
  });

  it('se pierde si su civilización deja el sistema', () => {
    const { world, ocean, civ } = withBase();
    civ.systems = [];
    drainEvents(world);
    updateBases(world, rules);
    expect(ocean.moon?.base).toBeUndefined();
    const lost = drainEvents(world).find((e) => e.type === 'moon_base_lost')!;
    expect(journalText(lost, rules, world)).toBe(
      `Se abandona la base sobre el hielo de ${planetName(ocean)}`,
    );
    expect(historyText(ocean.history.at(-1)!)).toBe('se abandona la base del hielo');
  });
});

describe('reclamar un sistema', () => {
  it('sin planetas que colonizar, la nave va a una luna vacía', () => {
    const world = createWorld(rules, 4);
    const star = sun(world, 40, 40);
    const giant = planet(world, star, 'giant', 'gas_giant', 5);
    world.planets = [giant];
    world.moons = [];
    const icy = moon(world, giant, 'icy_moon', 6);
    expect(claimTarget(world, star, rules)?.id).toBe(icy.id);
  });

  it('un planeta vacío va antes que una luna', () => {
    const world = createWorld(rules, 4);
    const star = sun(world, 40, 40);
    const giant = planet(world, star, 'giant', 'gas_giant', 5);
    const rock = planet(world, star, 'rocky', 'rocky', 1.5);
    world.planets = [giant, rock];
    world.moons = [];
    moon(world, giant, 'icy_moon', 6);
    expect(claimTarget(world, star, rules)?.id).toBe(rock.id);
  });
});
