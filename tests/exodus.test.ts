// Huir de la muerte de su estrella (sim/exodus.ts): la interestelar mueve su planeta a la zona
// templada nueva (lejos de la gigante roja y luego cerca de la enana blanca), la espacial se muda
// a otro planeta de su sistema perdiendo parte de su gente, y sin refugio el calor la mata.
// También: la vida sigue (y puede aparecer) junto a una enana blanca que aún da luz.
import { describe, expect, it } from 'vitest';
import { rules } from '../src/rules/config';
import type { Rules } from '../src/rules/config';
import { exodusLoss, scorching, survivorShare } from '../src/rules/exodus';
import { COMPOSITION_LENGTH } from '../src/rules/groups';
import { stageIndex } from '../src/rules/life';
import { historyText } from '../src/render/ui/planetHistory';
import { exodusNotice } from '../src/render/ui/lifeNotices';
import type { Body } from '../src/sim/bodies';
import { createCiv } from '../src/sim/civ';
import { steerTarget, updateExodus } from '../src/sim/exodus';
import { claimTarget, colonizable } from '../src/sim/expansion';
import { startLife, updateLife } from '../src/sim/life';
import { formPlanets, planetClimate, type Planet } from '../src/sim/planets';
import { surfaceLifeInput } from '../src/sim/surface';
import { addStar, createWorld, drainEvents, type World } from '../src/sim/world';
import type { SimEvent } from '../src/sim/events';

const ALL = [1, 6, 7, 8, 13, 14, 15, 16, 22, 26, 29, 47, 50, 57, 78, 79, 92];

function sun(world: World): Body {
  const c = new Array<number>(COMPOSITION_LENGTH).fill(0);
  c[0] = 70;
  return addStar(world, { mass: 1, x: 20, y: 20, composition: c }, rules);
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

/** Reglas sin azar de colapsos, fogonazos ni expansión que estorbe. */
function calm(): Rules {
  const r = structuredClone(rules);
  r.life.collapseChance = 0;
  r.life.atomSelfDestruct = 0;
  r.stars.flare.everyMyMin = 1e12;
  r.stars.flare.everyMyMax = 1e12;
  r.life.expansion.colonyEveryMy = 1e9;
  r.life.expansion.claimEveryMy = 1e9;
  r.life.sharedPlanet = { ...r.life.sharedPlanet, birthChance: 0 };
  return r;
}

function civWorld(stage: string, extra: number[] = []) {
  const world = createWorld(rules, 3);
  const star = sun(world);
  const home = planetOf(world, star);
  const others = extra.map((d) => planetOf(world, star, d));
  startLife(world, home, star);
  const civ = createCiv(world, rules, home, star)!;
  civ.stage = stageIndex(stage, rules);
  civ.stageYears = -1e12;
  home.life!.stage = civ.stage;
  drainEvents(world);
  return { world, star, home, others, civ };
}

function check(world: World, r: Rules): SimEvent[] {
  world.year += r.life.checkYears;
  updateLife(world, r, r.life.checkYears);
  return drainEvents(world);
}

describe('reglas de la huida', () => {
  it('abrasa por encima de domeMaxK', () => {
    const k = rules.life.exodus.domeMaxK;
    expect(scorching(k, rules)).toBe(false);
    expect(scorching(k + 1, rules)).toBe(true);
  });

  it('la pérdida va de lossMin a lossMax', () => {
    const e = rules.life.exodus;
    expect(exodusLoss(0, rules)).toBeCloseTo(e.lossMin);
    expect(exodusLoss(1, rules)).toBeCloseTo(e.lossMax);
    expect(exodusLoss(0.5, rules)).toBeCloseTo((e.lossMin + e.lossMax) / 2);
    expect(e.lossMin).toBe(0.25);
    expect(e.lossMax).toBe(0.6);
  });

  it('la gente se recupera en recoverMy', () => {
    const my = rules.life.exodus.recoverMy * 1e6;
    expect(survivorShare(0.5, 0, rules)).toBe(0.5);
    expect(survivorShare(0.5, my / 2, rules)).toBeCloseTo(0.75);
    expect(survivorShare(0.5, my * 2, rules)).toBe(1);
  });
});

describe('interestelar: mueve su planeta', () => {
  function interstellar() {
    const out = civWorld('interstellar');
    out.star.phase = 'red_giant';
    out.star.phaseYears = 0;
    return out;
  }

  it('la gigante roja lo abrasa: lo aleja a su zona templada nueva', () => {
    const { world, star, home, civ } = interstellar();
    expect(scorching(planetClimate(home, star, rules).tempK, rules)).toBe(true);
    const events = check(world, calm());
    const steered = events.find((e) => e.type === 'planet_steered');
    expect(steered).toMatchObject({
      id: home.id,
      civId: civ.id,
      outward: true,
      hostPhase: 'red_giant',
    });
    expect(home.distance).toBeGreaterThan(5);
    expect(planetClimate(home, star, rules).temperate).toBe(true);
    expect(home.life?.civId).toBe(civ.id);
    expect(historyText(home.history.at(-1)!)).toContain(`${civ.name} lo lleva a`);
    expect(exodusNotice(steered!)).toContain('aleja su planeta');
  });

  it('queda una enana blanca: lo acerca a su calor, y la vida sigue', () => {
    const { world, star, home, civ } = interstellar();
    const r = calm();
    check(world, r);
    star.phase = 'white_dwarf';
    star.phaseYears = 0;
    const events = check(world, r);
    expect(events.find((e) => e.type === 'life_ended')).toBeUndefined();
    const steered = events.find((e) => e.type === 'planet_steered');
    expect(steered).toMatchObject({ outward: false, hostPhase: 'white_dwarf' });
    expect(planetClimate(home, star, rules).temperate).toBe(true);
    expect(home.distance).toBeLessThan(2);
    expect(home.life?.civId).toBe(civ.id);
  });

  it('al enfriarse la enana blanca lo va acercando más', () => {
    const { world, star, home } = interstellar();
    const r = calm();
    star.phase = 'white_dwarf';
    star.phaseYears = 0;
    check(world, r);
    const before = home.distance;
    star.phaseYears = rules.remnants.whiteDwarfCooling.coolMy * 1e6 * 0.5;
    check(world, r);
    expect(home.distance).toBeLessThan(before);
    expect(planetClimate(home, star, rules).temperate).toBe(true);
  });

  it('no pone dos planetas en la misma órbita', () => {
    const { world, star, home, others } = civWorld('interstellar', [12]);
    star.phase = 'red_giant';
    const to = steerTarget(world, rules, home, star)!;
    expect(Math.abs(Math.log(to / others[0]!.distance))).toBeGreaterThan(0.05);
  });

  it('en secuencia principal no toca las colonias de cúpula', () => {
    const { world, star, others, civ } = civWorld('interstellar', [5]);
    const cold = others[0]!;
    startLife(world, cold, star, 'colony');
    cold.life!.civId = civ.id;
    updateExodus(world, rules);
    expect(cold.distance).toBe(5);
  });
});

describe('espacial: se muda o muere', () => {
  it('se muda a un planeta lejano que aguante y pierde entre el 25 y el 60 % de su gente', () => {
    const { world, star, home, others, civ } = civWorld('space', [6]);
    const refuge = others[0]!;
    star.phase = 'red_giant';
    const events = check(world, calm());
    const exodus = events.find((e) => e.type === 'civ_exodus')!;
    expect(exodus).toMatchObject({ civId: civ.id, id: refuge.id, fromId: home.id });
    expect(Number(exodus.loss)).toBeGreaterThanOrEqual(25);
    expect(Number(exodus.loss)).toBeLessThanOrEqual(60);
    expect(home.life).toBeNull();
    expect(home.history.at(-1)).toMatchObject({ kind: 'extinct', cause: 'exodus' });
    expect(refuge.life?.civId).toBe(civ.id);
    expect(refuge.life?.survivors?.share).toBeCloseTo(1 - Number(exodus.loss) / 100, 2);
    expect(historyText(refuge.history.at(-1)!)).toContain(`se perdió el ${exodus.loss} %`);
    expect(world.civs).toContain(civ);
    expect(exodusNotice(exodus)).toContain(`se pierde el ${exodus.loss} % de su gente`);
    // No avisa también como una colonia normal.
    expect(events.some((e) => e.type === 'civ_claimed' && e.kind === 'exodus')).toBe(true);
  });

  it('los supervivientes tienen menos ciudades hasta que se recuperan', () => {
    const { world, star, others } = civWorld('space', [6]);
    star.phase = 'red_giant';
    check(world, calm());
    const refuge = others[0]!;
    const fewer = surfaceLifeInput(world, rules, refuge).peoples[0]!.cities;
    refuge.life!.survivors = undefined;
    const all = surfaceLifeInput(world, rules, refuge).peoples[0]!.cities;
    expect(fewer).toBeLessThanOrEqual(all);
    refuge.life!.survivors = { share: 0.4, year: world.year - rules.life.exodus.recoverMy * 2e6 };
    expect(surfaceLifeInput(world, rules, refuge).peoples[0]!.cities).toBe(all);
  });

  it('sin refugio, la gigante roja la abrasa', () => {
    const { world, star, home } = civWorld('space');
    star.phase = 'red_giant';
    const events = check(world, calm());
    expect(events.find((e) => e.type === 'life_ended')).toMatchObject({ cause: 'scorched' });
    expect(home.life).toBeNull();
  });

  it('una etapa sin cúpulas ni naves muere por el clima, como antes', () => {
    const { world, star } = civWorld('atom', [6]);
    star.phase = 'red_giant';
    const events = check(world, calm());
    expect(events.find((e) => e.type === 'life_ended')).toMatchObject({ cause: 'climate' });
    expect(events.some((e) => e.type === 'civ_exodus')).toBe(false);
  });
});

describe('nadie coloniza un planeta que abrasa', () => {
  it('una gigante roja muy cerca: ni colonia ni reclamo (moriría enseguida, en bucle)', () => {
    const world = createWorld(rules, 4);
    const star = sun(world);
    const hot = planetOf(world, star, 0.3);
    hot.type = 'lava';
    star.phase = 'red_giant';
    expect(scorching(planetClimate(hot, star, rules).tempK, rules)).toBe(true);
    expect(colonizable(world, hot, rules)).toBe(false);
    expect(claimTarget(world, star, rules)).toBeNull();
    // Con la estrella en secuencia principal ese planeta sí se puede colonizar.
    star.phase = 'main_sequence';
    hot.distance = 0.6;
    expect(scorching(planetClimate(hot, star, rules).tempK, rules)).toBe(false);
    expect(colonizable(world, hot, rules)).toBe(true);
  });

  it('una espacial con un planeta abrasado en su sistema no lo coloniza', () => {
    const { world, star, others, civ } = civWorld('space', [0.3]);
    const hot = others[0]!;
    hot.type = 'lava';
    star.phase = 'red_giant';
    const r = calm();
    r.life.expansion.colonyEveryMy = 0;
    const events = check(world, r);
    expect(hot.life).toBeNull();
    expect(events.some((e) => e.type === 'civ_claimed' && e.planetId === hot.id)).toBe(false);
    expect(civ).toBeDefined();
  });
});

describe('vida junto a una enana blanca', () => {
  it('aparece la vida si la enana blanca aún calienta el planeta', () => {
    const world = createWorld(rules, 5);
    const star = sun(world);
    const p = planetOf(world, star);
    // Junto a una enana blanca el planeta es viejo: su bombardeo temprano acabó hace mucho.
    p.bornYear = world.year - 1e10;
    star.phase = 'white_dwarf';
    star.phaseYears = 0;
    p.stableYears = 1e12;
    const events = check(world, calm());
    expect(events.find((e) => e.type === 'life_started')).toMatchObject({
      id: p.id,
      hostPhase: 'white_dwarf',
    });
  });

  it('una enana blanca fría ya no sostiene la vida del planeta', () => {
    const { world, star, home } = civWorld('tribes');
    star.phase = 'white_dwarf';
    star.phaseYears = rules.remnants.whiteDwarfCooling.coolMy * 1e6;
    const events = check(world, calm());
    expect(events.find((e) => e.type === 'life_ended')).toMatchObject({ cause: 'climate' });
    expect(home.life).toBeNull();
  });
});
