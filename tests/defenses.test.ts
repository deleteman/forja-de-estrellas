// Las civilizaciones se defienden de las catástrofes que pasan solas (fase 9, anexo 1 § 5): la
// Electrónica ve venir el supervolcán y evacúa, la Espacial desvía los asteroides que van a su
// planeta natal y la Interestelar los de todos sus planetas. Del bombardeo no se defiende nadie.
import { describe, expect, it } from 'vitest';
import { rules } from '../src/rules/config';
import { COMPOSITION_LENGTH } from '../src/rules/groups';
import { stageIndex } from '../src/rules/life';
import { DISASTERS } from '../src/rules/naturalDisasters';
import { PlanetAlarms } from '../src/render/planetAlarms';
import type { PixelCtx } from '../src/render/painter';
import { hazardNotes } from '../src/render/ui/hazardText';
import { historyText, isCatastrophe } from '../src/render/ui/planetHistory';
import type { Body } from '../src/sim/bodies';
import { createCiv, type Civ } from '../src/sim/civ';
import { startLife } from '../src/sim/lifeState';
import { beltImpact } from '../src/sim/natural/beltImpact';
import { DEFENSES, defenderOf } from '../src/sim/natural/defenses';
import { supervolcano } from '../src/sim/natural/supervolcano';
import { CRATER } from '../src/sim/nuclear';
import { formPlanets, reclassify, type Belt, type Planet } from '../src/sim/planets';
import { populationLossFactor } from '../src/sim/populationLoss';
import { addStar, createWorld, drainEvents, type World } from '../src/sim/world';

const MY = 1e6;
/** Tantos años que la tirada sale seguro. */
const FOREVER = 1e13;
const ALL = [1, 6, 7, 8, 13, 14, 15, 16, 22, 26, 29, 47, 50, 57, 78, 79, 92];

function setup(stage: string): { world: World; star: Body; p: Planet; civ: Civ } {
  const world = createWorld(rules, 4);
  const c = new Array<number>(COMPOSITION_LENGTH).fill(0);
  c[0] = 70;
  const star = addStar(world, { mass: 1, x: 40, y: 30, composition: c }, rules);
  const p = formPlanets(world, rules, star, 1)[0]!;
  p.cls = 'rocky';
  p.distance = 1;
  p.heat = 0;
  p.mass = 1;
  p.bars = { iron: 0.2, rock: 0.5, water: 0.12, gases: 0.16, carbon: 0.02 };
  p.elements = [...ALL];
  reclassify(world, rules, p, star);
  world.year = p.bornYear + 2000 * MY;
  startLife(world, p, star);
  const civ = createCiv(world, rules, p, star)!;
  civ.stage = stageIndex(stage, rules);
  p.life!.stage = civ.stage;
  drainEvents(world);
  return { world, star, p, civ };
}

function belt(world: World, star: Body): Belt {
  const b: Belt = {
    id: 900,
    hostId: star.id,
    distance: 1,
    angle: 0,
    bars: { iron: 0.5, rock: 0.5, water: 0, gases: 0, carbon: 0 },
    elements: [26],
    bornYear: world.year,
  };
  world.belts.push(b);
  return b;
}

const ctxOf = (world: World, star: Body, p: Planet) => ({
  world,
  rules,
  p,
  host: star,
  years: FOREVER,
});
const craters = (p: Planet) => Object.values(p.surface ?? {}).filter((v) => v === CRATER).length;

describe('defensas', () => {
  it('cada defensa es una entrada de la tabla; nadie se defiende del bombardeo', () => {
    expect(DEFENSES.map((d) => d.id)).toEqual(['evacuate', 'deflect_home', 'deflect_all']);
    expect(DEFENSES.every((d) => d.guards !== ('bombardment' as never))).toBe(true);
    expect(rules.life.abilities.predictEruption).toBe('electronic');
    expect(rules.life.abilities.deflectHome).toBe('space');
    expect(rules.life.abilities.deflectAll).toBe('interstellar');
  });

  it('una Industrial no ve venir el supervolcán: estalla en el momento', () => {
    const { world, star, p } = setup('industrial');
    supervolcano.update(ctxOf(world, star, p));
    expect(p.eruption).toBeUndefined();
    expect(craters(p)).toBeGreaterThan(0);
    expect(drainEvents(world).map((e) => e.type)).toContain('supervolcano');
  });

  it('una Electrónica lo ve venir 10 M años antes, evacúa y no pierde etapa ni cosechas', () => {
    const { world, star, p, civ } = setup('electronic');
    supervolcano.update(ctxOf(world, star, p));
    expect(craters(p)).toBe(0);
    expect(p.eruption).toMatchObject({ year: world.year + DISASTERS.supervolcano.warnMy * MY });
    const warned = drainEvents(world).find((e) => e.type === 'civ_defended')!;
    expect(warned).toMatchObject({ kind: 'supervolcano', defense: 'evacuate', civId: civ.id });
    const h = p.history.at(-1)!;
    expect(h.kind).toBe('defended');
    expect(isCatastrophe(h)).toBe(false);
    expect(historyText(h)).toMatch(/ve venir un supervolcán y evacúa la zona$/);
    expect(hazardNotes(world, rules, p)).toContain('Supervolcán: estalla en 10 M años (evacuando)');

    // Antes de su hora no pasa nada; a su hora estalla, con la zona evacuada.
    world.year += 5 * MY;
    supervolcano.update(ctxOf(world, star, p));
    expect(craters(p)).toBe(0);
    world.year += 5 * MY;
    const stage = civ.stage;
    supervolcano.update(ctxOf(world, star, p));
    expect(p.eruption).toBeUndefined();
    expect(craters(p)).toBeGreaterThan(0);
    expect(drainEvents(world).find((e) => e.type === 'supervolcano')).toMatchObject({
      evacuated: true,
    });
    expect(historyText(p.history.at(-1)!)).toBe(
      'estalla un supervolcán: la zona ya estaba evacuada',
    );
    expect(civ.stage).toBe(stage);
    expect(populationLossFactor(world, p)).toBe(1);
  });

  it('una Espacial desvía el asteroide que va a su planeta natal: no cae ni vacía el cinturón', () => {
    const { world, star, p, civ } = setup('space');
    const b = belt(world, star);
    beltImpact.update(ctxOf(world, star, p));
    const events = drainEvents(world);
    expect(events.map((e) => e.type)).not.toContain('belt_impact');
    expect(events.find((e) => e.type === 'civ_defended')).toMatchObject({
      kind: 'belt_impact',
      defense: 'deflect_home',
      civId: civ.id,
      beltId: b.id,
    });
    expect(b.left ?? 1).toBe(1);
    expect(craters(p)).toBe(0);
    expect(historyText(p.history.at(-1)!)).toMatch(/desvía un asteroide del cinturón$/);
  });

  it('fuera de su planeta natal, la Espacial no lo desvía; la Interestelar sí', () => {
    const space = setup('space');
    space.civ.homeId = -1;
    belt(space.world, space.star);
    expect(defenderOf(space.world, rules, space.p, 'belt_impact')).toBeNull();
    beltImpact.update(ctxOf(space.world, space.star, space.p));
    expect(drainEvents(space.world).map((e) => e.type)).toContain('belt_impact');

    const far = setup('interstellar');
    far.civ.homeId = -1;
    belt(far.world, far.star);
    expect(defenderOf(far.world, rules, far.p, 'belt_impact')?.defense.id).toBe('deflect_all');
    beltImpact.update(ctxOf(far.world, far.star, far.p));
    expect(drainEvents(far.world).map((e) => e.type)).not.toContain('belt_impact');
  });

  it('en la vista de sistema, el asteroide desviado choca con el escudo y sigue de largo', () => {
    const { world, star, p } = setup('space');
    belt(world, star);
    const alarms = new PlanetAlarms();
    alarms.observe([p], 0);
    beltImpact.update(ctxOf(world, star, p));
    alarms.observe([p], 1);
    expect(alarms.deflection(p.id, 1.1)).not.toBeNull();
    expect(alarms.beltSpark(p.id, 1.1)).toBeNull();
    const fills: string[] = [];
    const ctx = {
      fillStyle: '',
      globalAlpha: 1,
      fillRect() {
        fills.push(String(this.fillStyle));
      },
    } as PixelCtx;
    alarms.drawDeflection(ctx, 10, 10, 50, 50, 3, 0.7);
    expect(fills).toContain('#8ad8ff');
  });
});
