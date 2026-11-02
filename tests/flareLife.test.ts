// Fogonazos de enana roja y la vida: las enanas rojas se calman con la edad, tienen fogonazos
// haya vida o no, y a la vida que aún no es civilización un fogonazo puede matarla, hacerla mutar
// (avanzar o retroceder una etapa) o dejarla igual. Todo queda en la historia del planeta.
import { describe, expect, it } from 'vitest';
import { rules } from '../src/rules/config';
import type { Rules } from '../src/rules/config';
import { flareEffect } from '../src/rules/civs';
import { COMPOSITION_LENGTH } from '../src/rules/groups';
import { flareActivity, lifeConditions, stageIndex } from '../src/rules/life';
import { historyText, isCatastrophe } from '../src/render/ui/planetHistory';
import type { Body } from '../src/sim/bodies';
import type { SimEvent } from '../src/sim/events';
import { lifeFacts, startLife, updateLife } from '../src/sim/life';
import { formPlanets, reclassify, type Planet } from '../src/sim/planets';
import { addStar, createWorld, drainEvents, type World } from '../src/sim/world';

const F = rules.stars.flare;

/** Reglas con un fogonazo en cada comprobación y el efecto que se quiera. */
function flaring(kill: number, up: number, down: number): Rules {
  const r = structuredClone(rules);
  r.life.collapseChance = 0;
  r.stars.flare.everyMyMin = 0.001;
  r.stars.flare.everyMyMax = 0.001;
  r.stars.flare.killChance = kill;
  r.stars.flare.mutateUpChance = up;
  r.stars.flare.mutateDownChance = down;
  return r;
}

function redDwarf(world: World): Body {
  const c = new Array<number>(COMPOSITION_LENGTH).fill(0);
  c[0] = 70;
  c[3] = 2;
  c[4] = 2;
  return addStar(world, { mass: 0.3, x: 40, y: 30, composition: c }, rules);
}

/** Un planeta templado con agua, dentro del alcance de los fogonazos. */
function nearPlanet(world: World, s: Body, elements = [1, 6, 7, 8, 15, 16]): Planet {
  const p = formPlanets(world, rules, s, 1)[0]!;
  p.cls = 'rocky';
  p.heat = 0;
  p.bars = { iron: 0.2, rock: 0.4, water: 0.3, gases: 0.05, carbon: 0.05 };
  p.elements = elements;
  for (let d = 0.02; d < F.radiusAU; d += 0.005) {
    p.distance = d;
    reclassify(world, rules, p, s);
    if (lifeFacts(world, rules, p, s).temperate) break;
  }
  drainEvents(world);
  return p;
}

function pass(world: World, r: Rules, my: number, chunkMy = 10): SimEvent[] {
  const out: SimEvent[] = [];
  for (let t = 0; t < my; t += chunkMy) {
    world.year += chunkMy * 1e6;
    updateLife(world, r, chunkMy * 1e6);
    out.push(...drainEvents(world));
  }
  return out;
}

describe('las enanas rojas se calman con la edad', () => {
  it('actividad completa de jóvenes; luego la mitad cada calmHalfMy', () => {
    expect(flareActivity(0, rules)).toBe(1);
    expect(flareActivity(F.youngMy * 1e6, rules)).toBe(1);
    expect(flareActivity((F.youngMy + F.calmHalfMy) * 1e6, rules)).toBeCloseTo(0.5, 10);
    expect(flareActivity((F.youngMy + 3 * F.calmHalfMy) * 1e6, rules)).toBeCloseTo(0.125, 10);
  });

  it('una vieja deja la estrella tranquila para la vida; una joven no', () => {
    const world = createWorld(rules, 1);
    const s = redDwarf(world);
    const p = nearPlanet(world, s);
    s.age = 0;
    expect(lifeConditions(lifeFacts(world, rules, p, s), rules).quietStar).toBe(false);
    s.age = (F.youngMy + 3 * F.calmHalfMy) * 1e6;
    expect(flareActivity(s.age, rules)).toBeLessThan(F.quietBelow);
    expect(lifeConditions(lifeFacts(world, rules, p, s), rules).quietStar).toBe(true);
  });

  it('una vieja tiene muchos menos fogonazos que una joven', () => {
    const count = (ageMy: number) => {
      const world = createWorld(rules, 2);
      const s = redDwarf(world);
      s.age = ageMy * 1e6;
      return pass(world, rules, 3000).filter((e) => e.type === 'flare').length;
    };
    const young = count(0);
    const old = count(F.youngMy + 5 * F.calmHalfMy);
    expect(young).toBeGreaterThanOrEqual(10);
    expect(old).toBeLessThanOrEqual(3);
  });

  it('hay fogonazos aunque no haya vida (se ven igual)', () => {
    const world = createWorld(rules, 3);
    const s = redDwarf(world);
    nearPlanet(world, s);
    const events = pass(world, flaring(1, 0, 0), 30);
    expect(events.some((e) => e.type === 'flare' && e.id === s.id)).toBe(true);
  });
});

describe('qué le hace un fogonazo a la vida', () => {
  it('reparte según killChance, mutateUpChance y mutateDownChance', () => {
    expect(flareEffect(0, rules)).toBe('kill');
    expect(flareEffect(F.killChance + 0.01, rules)).toBe('mutate_up');
    expect(flareEffect(F.killChance + F.mutateUpChance + 0.01, rules)).toBe('mutate_down');
    expect(flareEffect(0.999, rules)).toBe('survive');
  });

  it('mutaciones que la hacen avanzar: de microbios a vida compleja, y queda escrito', () => {
    const world = createWorld(rules, 4);
    const s = redDwarf(world);
    const p = nearPlanet(world, s);
    startLife(world, p, s, 'seeded');
    drainEvents(world);
    const events = pass(world, flaring(0, 1, 0), 10);
    expect(p.life?.stage).toBe(1);
    expect(events.find((e) => e.type === 'life_mutated')).toMatchObject({
      up: true,
      cause: 'flare',
    });
    expect(events.find((e) => e.type === 'civ_stage')).toMatchObject({ cause: 'mutation' });
    const entry = p.history.find((h) => h.kind === 'mutation')!;
    expect(historyText(entry)).toBe(
      'un fogonazo de su estrella provoca mutaciones: llega a vida compleja',
    );
    expect(isCatastrophe(entry)).toBe(false);
  });

  it('sin los elementos de la etapa siguiente no avanza: resiste y queda escrito', () => {
    const world = createWorld(rules, 5);
    const s = redDwarf(world);
    // Sin oxígeno no hay vida compleja (rules.json: requires 8).
    const p = nearPlanet(world, s, [1, 6, 7, 15, 16]);
    startLife(world, p, s, 'seeded');
    pass(world, flaring(0, 1, 0), 10);
    expect(p.life?.stage).toBe(0);
    expect(historyText(p.history.find((h) => h.kind === 'survived')!)).toBe(
      'la vida resiste: un fogonazo de su estrella',
    );
  });

  it('mutaciones que la hacen retroceder: de vida compleja a microbios', () => {
    const world = createWorld(rules, 6);
    const s = redDwarf(world);
    const p = nearPlanet(world, s);
    startLife(world, p, s, 'seeded');
    p.life!.stage = 1;
    const events = pass(world, flaring(0, 0, 1), 10);
    expect(p.life?.stage).toBe(0);
    expect(events.find((e) => e.type === 'life_mutated')).toMatchObject({ up: false });
    const entry = p.history.find((h) => h.kind === 'mutation')!;
    expect(historyText(entry)).toBe('un fogonazo de su estrella daña la vida: vuelve a microbios');
    expect(isCatastrophe(entry)).toBe(true);
  });

  it('de microbios no se retrocede: resisten', () => {
    const world = createWorld(rules, 7);
    const s = redDwarf(world);
    const p = nearPlanet(world, s);
    startLife(world, p, s, 'seeded');
    pass(world, flaring(0, 0, 1), 10);
    expect(p.life?.stage).toBe(0);
    expect(p.history.some((h) => h.kind === 'survived')).toBe(true);
  });

  it('de vida compleja, una mutación hacia arriba hace nacer la civilización', () => {
    const world = createWorld(rules, 8);
    const s = redDwarf(world);
    const p = nearPlanet(world, s);
    startLife(world, p, s, 'seeded');
    p.life!.stage = stageIndex(rules.life.civFrom, rules) - 1;
    const events = pass(world, flaring(0, 1, 0), 10);
    expect(events.some((e) => e.type === 'civ_born')).toBe(true);
    expect(p.life?.civId).not.toBeNull();
  });
});
