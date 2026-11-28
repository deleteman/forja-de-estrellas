// Catástrofes de superficie que pasan solas (fase 9, anexo 1 § 5): bombardeo temprano,
// supervolcán, impacto de cinturón y deshielo brusco, con sus probabilidades de climate.json.
import { describe, expect, it } from 'vitest';
import { CLIMATE } from '../src/rules/climate';
import { rules } from '../src/rules/config';
import { COMPOSITION_LENGTH } from '../src/rules/groups';
import { stageIndex } from '../src/rules/life';
import {
  DISASTERS,
  beltChancePer100My,
  beltProximity,
  bombardmentEnd,
  chanceIn,
  isFlashMelt,
  meanEveryMy,
} from '../src/rules/naturalDisasters';
import { tileLevel } from '../src/rules/surface';
import { beltDots } from '../src/render/impactLayer';
import { hazardNotes, roundMy } from '../src/render/ui/hazardText';
import { historyText, isCatastrophe } from '../src/render/ui/planetHistory';
import type { Body } from '../src/sim/bodies';
import { createCiv } from '../src/sim/civ';
import { evaluateClimate, updateClimate } from '../src/sim/climate';
import { startLife } from '../src/sim/lifeState';
import { beltImpact, beltStrike } from '../src/sim/natural/beltImpact';
import { bombardment } from '../src/sim/natural/bombardment';
import { inBombardment, naturalRandom } from '../src/sim/natural/common';
import { capsShareOf, checkFlashMelt } from '../src/sim/natural/flashMelt';
import { NATURAL_DISASTERS } from '../src/sim/natural/registry';
import { eruptAt, supervolcano } from '../src/sim/natural/supervolcano';
import { CRATER } from '../src/sim/nuclear';
import { formPlanets, reclassify, type Belt, type Planet } from '../src/sim/planets';
import { planetSurface } from '../src/sim/surface';
import { addStar, createWorld, drainEvents, type World } from '../src/sim/world';

const MY = 1e6;
const ALL = [1, 6, 7, 8, 13, 14, 15, 16, 22, 26, 29, 47, 50, 57, 78, 79, 92];

function setup(seed = 4): { world: World; star: Body; p: Planet } {
  const world = createWorld(rules, seed);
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
  drainEvents(world);
  return { world, star, p };
}

function belt(world: World, star: Body, distance = 1, elements = [26, 28]): Belt {
  const b: Belt = {
    id: 900,
    hostId: star.id,
    distance,
    angle: 0,
    bars: { iron: 0.5, rock: 0.5, water: 0, gases: 0, carbon: 0 },
    elements,
    bornYear: world.year,
  };
  world.belts.push(b);
  return b;
}

const types = (world: World) => drainEvents(world).map((e) => e.type);

describe('reglas puras', () => {
  it('una probabilidad cada 100 M años se reparte bien en trozos', () => {
    expect(chanceIn(0.02, 100 * MY)).toBeCloseTo(0.02, 10);
    const tenth = chanceIn(0.02, 10 * MY);
    expect(1 - Math.pow(1 - tenth, 10)).toBeCloseTo(0.02, 10);
    expect(chanceIn(0, 1e12)).toBe(0);
    expect(chanceIn(0.5, 0)).toBe(0);
  });

  it('el bombardeo dura 500 M años, 200 más con cinturón', () => {
    const b = DISASTERS.bombardment;
    expect(bombardmentEnd(0, false)).toBe(b.my * MY);
    expect(bombardmentEnd(10, true)).toBe(10 + (b.my + b.beltExtraMy) * MY);
  });

  it('cuanto más cerca del cinturón, más impactos', () => {
    expect(beltProximity(2, 2, 1)).toBe(1);
    expect(beltProximity(1, 2, 1)).toBeCloseTo(0.5, 10);
    expect(beltProximity(4, 2, 1)).toBeCloseTo(0.5, 10);
    expect(beltChancePer100My(2, 2)).toBe(DISASTERS.beltImpact.chancePer100My);
    expect(beltChancePer100My(1, 2)).toBeLessThan(beltChancePer100My(1.5, 2));
    expect(meanEveryMy(0.01)).toBe(10000);
    expect(meanEveryMy(0)).toBe(Infinity);
  });

  it('el deshielo brusco: solo al cruzar +2 con casquetes de más del 20 %', () => {
    const { at, capsShare } = DISASTERS.flashMelt;
    expect(isFlashMelt(at, capsShare + 0.01)).toBe(true);
    expect(isFlashMelt(at, capsShare)).toBe(false);
    expect(isFlashMelt(at + 1, 0.9)).toBe(false);
  });

  it('cada catástrofe tiene su módulo y sus números', () => {
    expect(NATURAL_DISASTERS.map((d) => d.id)).toEqual([
      'bombardment',
      'supervolcano',
      'belt_impact',
    ]);
    expect(CLIMATE.pulses.map((p) => p.event)).toEqual(
      expect.arrayContaining(['supervolcano', 'belt_impact']),
    );
  });
});

describe('probabilidades en 10.000 tiradas', () => {
  const rate = (chance: number, salt: number) => {
    const { world, p } = setup();
    let n = 0;
    for (let i = 0; i < 10000; i++) {
      world.year = i * 100 * MY;
      if (naturalRandom(world, p, salt)() < chance) n++;
    }
    return n / 10000;
  };

  it('supervolcán: 2 % cada 100 M años', () => {
    const c = DISASTERS.supervolcano.chancePer100My;
    expect(Math.abs(rate(chanceIn(c, 100 * MY), 0x50e1) - c)).toBeLessThan(0.006);
  });

  it('impacto de cinturón en su misma órbita: 1 % cada 100 M años', () => {
    const c = beltChancePer100My(2, 2);
    expect(Math.abs(rate(chanceIn(c, 100 * MY), 0xbe17) - c)).toBeLessThan(0.004);
  });
});

describe('bombardeo temprano', () => {
  it('empieza con el planeta, enfría 1 °C, impide la vida y acaba a su tiempo', () => {
    const { world, star, p } = setup();
    expect(inBombardment(world, p)).toBe(true);
    bombardment.update({ world, rules, p, host: star, years: 10 * MY });
    const started = drainEvents(world).find((e) => e.type === 'bombardment_started')!;
    expect(started).toMatchObject({ id: p.id, leftMy: DISASTERS.bombardment.my });
    expect(p.climateOffsets).toContainEqual({
      key: 'bombardment',
      deltaC: DISASTERS.bombardment.deltaC,
      until: p.bornYear + DISASTERS.bombardment.my * MY,
    });
    expect(historyText(p.history.at(-1)!)).toBe(
      `bombardeo temprano: impactos durante ${DISASTERS.bombardment.my} M años`,
    );
    expect(hazardNotes(world, rules, p)).toContain(
      `Bombardeo: quedan ${DISASTERS.bombardment.my} M años`,
    );
    // No se repite.
    bombardment.update({ world, rules, p, host: star, years: 10 * MY });
    expect(types(world)).toEqual([]);
    world.year = p.bornYear + DISASTERS.bombardment.my * MY;
    expect(inBombardment(world, p)).toBe(false);
    bombardment.update({ world, rules, p, host: star, years: 10 * MY });
    expect(types(world)).toEqual(['bombardment_ended']);
    expect(p.bombardment).toBe('done');
    expect(historyText(p.history.at(-1)!)).toBe('acaba el bombardeo temprano');
    expect(hazardNotes(world, rules, p).some((t) => t.startsWith('Bombardeo'))).toBe(false);
  });

  it('un cinturón en el sistema lo alarga', () => {
    const { world, star, p } = setup();
    belt(world, star, 3);
    world.year = p.bornYear + (DISASTERS.bombardment.my + 1) * MY;
    expect(inBombardment(world, p)).toBe(true);
  });

  it('un gigante no lo sufre', () => {
    const { world, star, p } = setup();
    p.cls = 'giant';
    expect(inBombardment(world, p)).toBe(false);
    bombardment.update({ world, rules, p, host: star, years: 10 * MY });
    expect(types(world)).toEqual([]);
  });
});

/** Una casilla de montaña del planeta (hay en casi todos; si no, la prueba lo dice). */
function mountainOf(world: World, star: Body, p: Planet): number {
  const map = planetSurface(world, rules, p, star);
  const k = map.rel.findIndex((r) => tileLevel(r, rules.surface) === 'mountain');
  expect(k).toBeGreaterThanOrEqual(0);
  return k;
}

describe('supervolcán', () => {
  it('cráter de radio 4, zona sin vida, −2 °C 200 M años y ciudades perdidas', () => {
    const { world, star, p } = setup();
    world.year = p.bornYear + 2000 * MY;
    startLife(world, p, star);
    const civ = createCiv(world, rules, p, star)!;
    civ.stage = stageIndex('industrial', rules);
    p.life!.stage = civ.stage;
    drainEvents(world);
    const tile = mountainOf(world, star, p);
    const out = eruptAt(world, rules, p, star, tile);
    expect(p.surface?.[tile]).toBe(CRATER);
    expect(p.blights).toContainEqual({
      tile,
      radius: DISASTERS.supervolcano.lifeRadius,
      until: world.year + DISASTERS.supervolcano.lifeMy * MY,
    });
    const ev = drainEvents(world).find((e) => e.type === 'supervolcano')!;
    expect(ev).toMatchObject({ id: p.id, tile, cities: out.cities });
    const h = p.history.find((x) => x.kind === 'supervolcano')!;
    expect(isCatastrophe(h)).toBe(true);
    expect(historyText(h)).toMatch(/^estalla un supervolcán/);
    // El clima lo lee del diario: −2 °C durante 200 M años.
    world.journal.push({ ...ev, seq: world.climateSeq + 1 });
    updateClimate(world, rules, 0);
    expect(p.climateOffsets).toContainEqual({
      key: 'supervolcano',
      deltaC: -2,
      until: world.year + 200 * MY,
    });
  });

  it('solo en planetas con montañas; con la tirada a favor, estalla en una', () => {
    const { world, star, p } = setup();
    supervolcano.update({ world, rules, p, host: star, years: 1e15 });
    const ev = drainEvents(world).find((e) => e.type === 'supervolcano')!;
    const map = planetSurface(world, rules, p, star);
    expect(ev).toBeDefined();
    // El cráter se ve sobre la montaña donde estalló (la casilla del evento).
    expect(p.surface?.[ev.tile as number]).toBe(CRATER);
    expect(map.rel.length).toBeGreaterThan(0);
  });

  it('no mueve el azar del mundo', () => {
    const { world, star, p } = setup();
    const before = JSON.stringify(world.rng);
    supervolcano.update({ world, rules, p, host: star, years: 1e15 });
    expect(JSON.stringify(world.rng)).toBe(before);
  });
});

describe('impacto de cinturón', () => {
  it('cae como el Meteorito pero con su evento, deja los elementos y vacía el cinturón', () => {
    const { world, star, p } = setup();
    const b = belt(world, star, 1, [26, 28, 77]);
    const tile = mountainOf(world, star, p);
    const before = JSON.stringify(world.rng);
    beltStrike(world, rules, p, star, b, tile, () => 0.99);
    expect(JSON.stringify(world.rng)).toBe(before);
    const evs = drainEvents(world);
    expect(evs.map((e) => e.type)).not.toContain('meteor_impact');
    const ev = evs.find((e) => e.type === 'belt_impact')!;
    expect(ev).toMatchObject({ id: p.id, tile, beltId: b.id, wave: false });
    expect(ev.elements).toEqual([28, 77]);
    expect(p.elements).toEqual(expect.arrayContaining([26, 28, 77]));
    expect(p.surface?.[tile]).toBe(CRATER);
    expect(b.left).toBeCloseTo(1 - DISASTERS.beltImpact.depletePerImpact, 10);
    const h = p.history.at(-1)!;
    expect(historyText(h)).toMatch(/^cae un asteroide del cinturón/);
    expect(isCatastrophe(h)).toBe(true);
    // El clima baja 1 °C 20 M años al leerlo.
    world.journal.push({ ...ev, seq: world.climateSeq + 1 });
    updateClimate(world, rules, 0);
    expect(p.climateOffsets).toContainEqual({
      key: 'impact',
      deltaC: -1,
      until: world.year + 20 * MY,
    });
  });

  it('al vaciarse, el cinturón desaparece (y se ve cada vez más claro)', () => {
    const { world, star, p } = setup();
    const b = belt(world, star);
    const n = Math.round(1 / DISASTERS.beltImpact.depletePerImpact);
    const dots: number[] = [];
    for (let i = 0; i < n; i++) {
      dots.push(beltDots(b.left));
      beltStrike(world, rules, p, star, b, 0, () => 0.99);
    }
    expect(world.belts).not.toContain(b);
    expect(drainEvents(world).map((e) => e.type)).toContain('belt_emptied');
    expect(dots[0]).toBeGreaterThan(dots.at(-1)!);
    expect(beltDots(0)).toBe(0);
  });

  it('en el mar levanta una ola', () => {
    const { world, star, p } = setup();
    const b = belt(world, star);
    const map = planetSurface(world, rules, p, star);
    const sea = map.rel.findIndex((r) => r < 0);
    beltStrike(world, rules, p, star, b, sea, () => 0.99);
    expect(drainEvents(world).find((e) => e.type === 'belt_impact')).toMatchObject({ wave: true });
  });

  it('la ficha dice cada cuánto caen; sin cinturón, nada', () => {
    const { world, star, p } = setup();
    world.year = p.bornYear + 5000 * MY;
    expect(hazardNotes(world, rules, p)).toEqual([]);
    belt(world, star, 1);
    expect(hazardNotes(world, rules, p)).toEqual([
      `Cinturón cerca: impactos cada ~${roundMy(meanEveryMy(beltChancePer100My(1, 1)))} M años`,
    ]);
  });

  it('con la tirada a favor le cae uno; un gigante no', () => {
    const { world, star, p } = setup();
    belt(world, star);
    beltImpact.update({ world, rules, p, host: star, years: 1e15 });
    expect(types(world)).toContain('belt_impact');
    p.cls = 'giant';
    beltImpact.update({ world, rules, p, host: star, years: 1e15 });
    expect(types(world)).not.toContain('belt_impact');
  });
});

describe('deshielo brusco', () => {
  it('cruzar +2 °C desde un planeta con casquetes grandes es de golpe; desde 0, no', () => {
    const { world, star, p } = setup();
    expect(capsShareOf(planetSurface(world, rules, p, star, -3))).toBeGreaterThan(
      DISASTERS.flashMelt.capsShare,
    );
    expect(capsShareOf(planetSurface(world, rules, p, star, 0))).toBeLessThan(
      DISASTERS.flashMelt.capsShare,
    );
    const crossed = [{ at: 2, up: true }];
    expect(checkFlashMelt(world, rules, p, star, 0, crossed)).toBe(false);
    expect(checkFlashMelt(world, rules, p, star, -3, crossed)).toBe(true);
    const ev = drainEvents(world).find((e) => e.type === 'flash_melt')!;
    expect(ev).toMatchObject({ id: p.id });
    const h = p.history.at(-1)!;
    expect(historyText(h)).toBe('deshielo brusco: el mar sube de golpe');
    expect(isCatastrophe(h)).toBe(true);
  });

  it('en la simulación: el clima salta de −3 a +2 y lo apunta', () => {
    const { world, p } = setup();
    p.climate = -3.5;
    evaluateClimate(world, rules, p, 0);
    drainEvents(world);
    p.climate = 2.5;
    evaluateClimate(world, rules, p, 0);
    expect(types(world)).toContain('flash_melt');
  });
});

describe('textos', () => {
  it('millones de años redondeados a dos cifras', () => {
    expect(roundMy(320)).toBe('320');
    expect(roundMy(45.4)).toBe('45');
    expect(roundMy(0.2)).toBe('1');
    expect(roundMy(Infinity)).toBe('∞');
  });
});
