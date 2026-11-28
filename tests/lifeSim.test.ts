// La vida en la simulación (fase 4): estabilidad, aparición, catástrofes, etapas de la
// civilización, atascos, autodestrucción, colapsos, laboratorio, guardado y logros.
import { describe, expect, it } from 'vitest';
import achievementsJson from '../data/achievements.json';
import { AchievementTracker, type AchievementDef } from '../src/achievements/tracker';
import { rules } from '../src/rules/config';
import type { Rules } from '../src/rules/config';
import { COMPOSITION_LENGTH } from '../src/rules/groups';
import { stageIndex } from '../src/rules/life';
import { lifeLines } from '../src/render/ui/planetSheet';
import { deserialize, serialize } from '../src/save/serialize';
import type { Body } from '../src/sim/bodies';
import { advanceCiv, regressCiv, type Civ } from '../src/sim/civ';
import { countOf } from '../src/sim/counts';
import type { SimEvent } from '../src/sim/events';
import { lifeStatus, updateLife } from '../src/sim/life';
import { DISASTERS } from '../src/rules/naturalDisasters';
import { formPlanets, giftAsteroid, reclassify, type Planet } from '../src/sim/planets';
import { addStar, createWorld, drainEvents, emit, type World } from '../src/sim/world';

/** Todo lo que hace falta para llegar a Interestelar (CHNOPS y los metales de cada etapa). */
const ALL_NEEDED = [1, 6, 7, 8, 13, 14, 15, 16, 22, 26, 29, 47, 50, 57, 78, 79, 92];

/** Reglas sin azar de colapso ni de autodestrucción (salvo que la prueba lo cambie). */
function calm(change: (r: Rules) => void = () => {}): Rules {
  const r = structuredClone(rules);
  r.life.collapseChance = 0;
  r.life.atomSelfDestruct = 0;
  // Personalidades neutras: estas pruebas miden los ritmos de la tabla, sin sus sesgos.
  r.life.personalities = r.life.personalities.map((k) => ({
    ...k,
    alliance: 0,
    expansionPace: 1,
    labPace: 1,
  }));
  // Una civilización por planeta: compartirlo se prueba en sharedPlanets.test.ts.
  r.life.sharedPlanet = { ...r.life.sharedPlanet, birthChance: 0, settleChance: 0 };
  change(r);
  return r;
}

function sun(world: World, x = 40, y = 30, mass = 1): Body {
  const composition = new Array<number>(COMPOSITION_LENGTH).fill(0);
  composition[0] = 70;
  composition[3] = 2;
  composition[4] = 2;
  return addStar(world, { mass, x, y, composition }, rules);
}

/** Un planeta oceánico a 1 UA con los elementos dados. */
/** Años de bombardeo temprano de un planeta sin cinturón en su sistema. */
const BOMBARDMENT_YEARS = DISASTERS.bombardment.my * 1e6;

/**
 * Una Tierra que ya pasó su bombardeo temprano (salvo con `fresh`, recién formada), para que las
 * pruebas de la vida midan desde que el contador puede arrancar.
 */
function earth(world: World, star: Body, elements = ALL_NEEDED, fresh = false): Planet {
  const p = formPlanets(world, rules, star, 1)[0]!;
  if (!fresh) p.bornYear = world.year - BOMBARDMENT_YEARS;
  p.cls = 'rocky';
  p.distance = 1;
  p.bars = { iron: 0.2, rock: 0.4, water: 0.3, gases: 0.05, carbon: 0.05 };
  p.elements = [...elements];
  reclassify(world, rules, p, star);
  drainEvents(world);
  return p;
}

/** Pasa `my` millones de años de vida, en trozos de `chunkMy`. Devuelve los eventos. */
function pass(world: World, r: Rules, my: number, chunkMy = 10): SimEvent[] {
  const out: SimEvent[] = [];
  for (let t = 0; t < my; t += chunkMy) {
    world.year += chunkMy * 1e6;
    updateLife(world, r, chunkMy * 1e6);
    out.push(...drainEvents(world));
  }
  return out;
}

const types = (events: SimEvent[]) => events.map((e) => e.type);
const stagesSeen = (events: SimEvent[]) =>
  events.filter((e) => e.type === 'civ_stage').map((e) => e.stage);

/** Un mundo con una Tierra y la vida ya en la etapa civFrom (Tribus). */
function withCiv(r: Rules, elements = ALL_NEEDED): { world: World; p: Planet; civ: Civ } {
  const world = createWorld(rules, 7);
  const star = sun(world);
  const p = earth(world, star, elements);
  pass(world, r, 500 + 1500 + 1000 + 10);
  const civ = world.civs[0]!;
  return { world, p, civ };
}

describe('aparición de la vida', () => {
  it('una Tierra junto a un Sol tiene vida a los 500 millones de años, no antes', () => {
    const world = createWorld(rules, 1);
    const p = earth(world, sun(world));
    expect(types(pass(world, calm(), 490))).not.toContain('life_started');
    expect(p.life).toBeNull();
    const events = pass(world, calm(), 10);
    const started = events.find((e) => e.type === 'life_started')!;
    expect(started).toMatchObject({ id: p.id, hostType: 'sunlike', origin: 'natural' });
    expect(p.life?.stage).toBe(0);
  });

  it('recién formada, el bombardeo temprano retrasa la vida: el contador no arranca hasta que acaba', () => {
    const world = createWorld(rules, 1);
    const p = earth(world, sun(world), ALL_NEEDED, true);
    const bombardMy = DISASTERS.bombardment.my;
    const events = pass(world, calm(), bombardMy + 480);
    expect(types(events)).not.toContain('life_started');
    expect(types(events)).toContain('bombardment_started');
    expect(types(events)).toContain('bombardment_ended');
    expect(p.life).toBeNull();
    expect(types(pass(world, calm(), 20))).toContain('life_started');
  });

  it('sin CHNOPS no aparece nunca', () => {
    const world = createWorld(rules, 1);
    const p = earth(world, sun(world), [1, 6, 7, 8, 16]);
    pass(world, calm(), 2000);
    expect(p.life).toBeNull();
    expect(p.stableYears).toBe(0);
  });

  it('la vida solo se mira cada checkYears (10.000 años)', () => {
    expect(rules.life.checkYears).toBe(10000);
    const world = createWorld(rules, 1);
    const p = earth(world, sun(world));
    updateLife(world, calm(), 5000);
    expect(p.stableYears).toBe(0);
    updateLife(world, calm(), 5000);
    expect(p.stableYears).toBe(10000);
  });

  it('con Facilidad de la vida 0 no aparece', () => {
    const world = createWorld(rules, 1);
    const p = earth(world, sun(world));
    pass(
      world,
      calm((r) => (r.laws.lifeEase = 0)),
      3000,
    );
    expect(p.life).toBeNull();
  });
});

describe('catástrofes: supernova cercana', () => {
  function supernovaAt(dx: number, r: Rules) {
    const world = createWorld(rules, 1);
    const star = sun(world);
    const p = earth(world, star);
    pass(world, r, 400);
    emit(world, { type: 'supernova', mass: 12, x: star.x + dx, y: star.y });
    pass(world, r, 200);
    return p;
  }

  it('a 3 celdas o menos reinicia el contador: a los 600 millones aún no hay vida', () => {
    expect(rules.life.supernovaDangerCells).toBe(3);
    const p = supernovaAt(3, calm());
    expect(p.life).toBeNull();
    expect(p.stableYears).toBeLessThan(500e6);
  });

  it('a más de 3 celdas no afecta', () => {
    expect(supernovaAt(3.5, calm()).life).not.toBeNull();
  });

  it('con «Supernovas peligrosas» apagado no afecta', () => {
    const p = supernovaAt(
      1,
      calm((r) => (r.laws.dangerousSupernovae = false)),
    );
    expect(p.life).not.toBeNull();
  });
});

describe('etapas', () => {
  it('microbios → vida compleja → tribus (nace una civilización) → ... → interestelar', () => {
    const world = createWorld(rules, 3);
    const p = earth(world, sun(world));
    const events = pass(world, calm(), 500 + 1500 + 1000 + 200 + 50 + 20 + 5 + 5 + 20 + 300);
    expect(stagesSeen(events)).toEqual([
      'complex',
      'tribes',
      'metals',
      'industrial',
      'electronic',
      'atom',
      'space',
      'interstellar',
    ]);
    expect(types(events)).toContain('civ_born');
    expect(world.civs).toHaveLength(1);
    expect(p.life?.civId).toBe(world.civs[0]!.id);
  });

  it('cada etapa dura lo que dice la tabla: la vida compleja llega a los 1.500 millones', () => {
    const world = createWorld(rules, 3);
    const p = earth(world, sun(world));
    pass(world, calm(), 500);
    pass(world, calm(), 1490);
    expect(p.life?.stage).toBe(0);
    pass(world, calm(), 10);
    expect(p.life?.stage).toBe(stageIndex('complex', rules));
  });

  it('sin uranio se queda en Electrónica y la ficha dice «atascada: falta uranio»', () => {
    const r = calm();
    const { world, p, civ } = withCiv(
      r,
      ALL_NEEDED.filter((z) => z !== 92),
    );
    pass(world, r, 1000);
    expect(civ.stage).toBe(stageIndex('electronic', rules));
    expect(civ.stuck).toBe(true);
    expect(civ.missing).toEqual([92]);
    const lines = lifeLines(lifeStatus(world, r, p));
    expect(lines.value).toBe('Electrónica');
    expect(lines.civ).toBe(civ.name);
    expect(lines.stuck).toBe('atascada: falta uranio');
  });

  it('regalarle el uranio la desatasca (`civ_stage` con unstuck)', () => {
    const r = calm();
    const { world, p, civ } = withCiv(
      r,
      ALL_NEEDED.filter((z) => z !== 92),
    );
    pass(world, r, 1000);
    world.discovered[92] = { year: 0, factory: 'kilonova', names: [] };
    expect(giftAsteroid(world, r, p, 92)).toBe(true);
    const events = pass(world, r, 10);
    const stage = events.find((e) => e.type === 'civ_stage')!;
    expect(stage).toMatchObject({ stage: 'atom', unstuck: true });
    expect(civ.stage).toBe(stageIndex('atom', rules));
  });

  it('una civilización que avanza sola no cuenta como desatascada', () => {
    const r = calm();
    const world = createWorld(rules, 3);
    earth(world, sun(world));
    const events = pass(world, r, 3200);
    expect(events.filter((e) => e.type === 'civ_stage').every((e) => e.unstuck === false)).toBe(
      true,
    );
  });

  it('con el interruptor de civilizaciones apagado se queda en vida compleja', () => {
    const r = calm((x) => (x.laws.civilizations = false));
    const world = createWorld(rules, 3);
    const p = earth(world, sun(world));
    pass(world, r, 4000);
    expect(world.civs).toHaveLength(0);
    expect(p.life?.stage).toBe(stageIndex('complex', rules));
  });

  it('Bendecir sube si tiene los elementos; Maldecir baja sin pasar de Tribus', () => {
    const r = calm();
    const { world, civ } = withCiv(r);
    expect(civ.stage).toBe(stageIndex('tribes', rules));
    expect(advanceCiv(world, r, civ, 'bless')).toBe(true);
    expect(civ.stage).toBe(stageIndex('metals', rules));
    expect(regressCiv(world, r, civ, 'curse')).toBe(true);
    expect(regressCiv(world, r, civ, 'curse')).toBe(false);
    expect(civ.stage).toBe(stageIndex('tribes', rules));
  });
});

describe('azar de la civilización', () => {
  it('al entrar en Átomo, con autodestrucción segura, desaparece y queda la vida compleja', () => {
    const r = calm((x) => (x.life.atomSelfDestruct = 1));
    const { world, p } = withCiv(r);
    const events = pass(world, r, 300);
    expect(stagesSeen(events)).toContain('atom');
    const died = events.find((e) => e.type === 'civ_died')!;
    expect(died).toMatchObject({ cause: 'self_destruct', stage: 'atom' });
    expect(world.civs.filter((c) => c.stage > stageIndex('atom', rules))).toHaveLength(0);
    expect(p.life).not.toBeNull();
  });

  it('la autodestrucción solo se tira una vez', () => {
    const r = calm((x) => (x.life.atomSelfDestruct = 1));
    const { world, civ } = withCiv(r);
    civ.selfDestructDone = true;
    const events = pass(world, r, 300);
    expect(types(events)).not.toContain('civ_died');
  });

  it('con colapso seguro baja una etapa cada collapseEveryMy y nunca de Tribus', () => {
    expect(rules.life.collapseEveryMy).toBe(100);
    expect(rules.life.collapseChance).toBe(0.05);
    const r = calm((x) => (x.life.collapseChance = 1));
    const { world, civ } = withCiv(r);
    // En Metales: la Industrial calienta el planeta y a +2 °C el mar ya la haría bajar (fase 9).
    civ.stage = stageIndex('metals', rules);
    civ.stageYears = -1e12; // que no suba sola mientras esperamos al colapso
    civ.collapseYears = 0;
    const events = pass(world, r, 100);
    expect(events.find((e) => e.type === 'collapse')).toMatchObject({
      fromStage: 'metals',
      stage: 'tribes',
    });
    // En Tribus ya no puede bajar más: no hay colapso.
    civ.stage = stageIndex('tribes', rules);
    civ.stageYears = -1e12;
    expect(types(pass(world, r, 500))).not.toContain('collapse');
    expect(civ.stage).toBe(stageIndex('tribes', rules));
  });

  it('el mismo mundo con la misma semilla da la misma historia', () => {
    const run = () => {
      const world = createWorld(rules, 42);
      earth(world, sun(world));
      return pass(world, rules, 5000).map((e) => `${e.type}:${e.stage ?? ''}:${e.year}`);
    };
    expect(run()).toEqual(run());
  });
});

describe('laboratorio', () => {
  it('en Átomo descubre el neptunio (93) en 10 a 50 millones de años', () => {
    const r = calm();
    const { world, civ } = withCiv(r);
    civ.stage = stageIndex('atom', rules);
    civ.stageYears = -1e12; // que no pase de etapa durante la prueba
    const events = pass(world, r, 60, 1);
    const lab = events.find((e) => e.type === 'lab_element')!;
    expect(lab).toMatchObject({ z: 93, factory: 'lab_atom', civId: civ.id });
    expect(lab.year - events[0]!.year).toBeLessThanOrEqual(51e6);
    expect(world.discovered[93]?.factory).toBe('lab_atom');
    expect(types(events)).toContain('element_discovered');
  });

  it('en Electrónica no fabrica nada', () => {
    const r = calm();
    const { world, civ } = withCiv(r);
    civ.stage = stageIndex('electronic', rules);
    civ.stageYears = -1e12;
    expect(types(pass(world, r, 200))).not.toContain('lab_element');
  });
});

describe('el final de la vida', () => {
  it('si su estrella muere (y no deja luz), se acaba la vida y la civilización', () => {
    const r = calm();
    const { world, p } = withCiv(r);
    const star = world.bodies[0]!;
    star.phase = 'neutron_star';
    const events = pass(world, r, 10);
    expect(events.find((e) => e.type === 'life_ended')).toMatchObject({ cause: 'star_died' });
    expect(events.find((e) => e.type === 'civ_died')).toMatchObject({ cause: 'star_died' });
    expect(p.life).toBeNull();
    expect(world.civs).toHaveLength(0);
  });

  it('si el planeta deja de ser templado, se acaba por el clima', () => {
    const r = calm();
    const world = createWorld(rules, 1);
    const p = earth(world, sun(world));
    pass(world, r, 510);
    p.distance = 0.3;
    const events = pass(world, r, 10);
    expect(events.find((e) => e.type === 'life_ended')).toMatchObject({ cause: 'climate' });
  });

  it('el planeta destruido lleva en el evento si tenía civilización', () => {
    const r = calm();
    const { world, p, civ } = withCiv(r);
    world.planets = [];
    emit(world, { type: 'planet_destroyed', id: p.id, civId: civ.id, hasLife: true });
    const events = pass(world, r, 10);
    expect(events.find((e) => e.type === 'civ_died')).toMatchObject({ cause: 'planet_destroyed' });
  });
});

describe('guardado', () => {
  it('la vida y las civilizaciones sobreviven a guardar y cargar', () => {
    const r = calm();
    const { world, p, civ } = withCiv(r);
    const loaded = deserialize(serialize(world, { unlocked: [], seen: [], years: {} }, 0), rules)!;
    expect(loaded.world.civs).toEqual(world.civs);
    expect(loaded.world.planets.find((q) => q.id === p.id)?.life?.civId).toBe(civ.id);
    expect(loaded.world.nextSeq).toBe(world.nextSeq);
  });

  it('una partida de la versión 2 carga sin vida', () => {
    const world = createWorld(rules, 1);
    earth(world, sun(world));
    const raw = JSON.parse(serialize(world, { unlocked: [], seen: [], years: {} }, 0));
    raw.version = 2;
    for (const k of ['civs', 'nextCivId', 'lifeClock', 'lifeCheckedYear', 'nextSeq', 'lifeSeq']) {
      delete raw.world[k];
    }
    for (const p of raw.world.planets) {
      delete p.life;
      delete p.stableYears;
      delete p.lastCatastrophe;
    }
    const loaded = deserialize(JSON.stringify(raw), rules)!;
    expect(loaded.world.civs).toEqual([]);
    expect(loaded.world.planets[0]).toMatchObject({ life: null, stableYears: 0 });
    pass(loaded.world, calm(), 500);
    expect(loaded.world.planets[0]!.life).not.toBeNull();
  });
});

describe('logros de la vida', () => {
  const defs = achievementsJson as AchievementDef[];

  function unlocked(events: SimEvent[], counts: Record<string, number> = {}): string[] {
    const t = new AchievementTracker(defs, { count: (n) => counts[n] ?? 0, state: () => 0 });
    for (const e of events) t.onEvent(e);
    t.check();
    return t.unlockedList.map((u) => u.def.id);
  }

  it('una partida hasta Interestelar da los logros de cada etapa', () => {
    const world = createWorld(rules, 3);
    earth(world, sun(world));
    const ids = unlocked(pass(world, calm(), 3600));
    for (const id of [
      'caldo_primordial',
      'respira',
      'tribu',
      'herreros',
      'chimeneas',
      'atomo',
      'despegue',
      'entre_las_estrellas',
      'hecho_por_manos',
    ]) {
      expect(ids, id).toContain(id);
    }
    expect(ids).not.toContain('regalo_de_los_dioses');
    expect(ids).not.toContain('lo_imposible');
  });

  it('Lo imposible, Regalo de los dioses, Oganesón y Jardín', () => {
    const ev = (type: string, data: Record<string, unknown>): SimEvent => ({
      type,
      year: 0,
      ...data,
    });
    expect(unlocked([ev('life_started', { hostType: 'red_dwarf' })])).toContain('lo_imposible');
    expect(unlocked([ev('civ_stage', { stage: 'atom', unstuck: true })])).toContain(
      'regalo_de_los_dioses',
    );
    expect(unlocked([ev('element_discovered', { z: 118 })])).toContain('oganeson');
    expect(unlocked([], { planets_with_life: 5 })).toContain('jardin');
    expect(unlocked([], { planets_with_life: 4 })).not.toContain('jardin');
  });

  it('Caldo primordial da Sembrar vida y Entre las estrellas da Bendecir', () => {
    const byId = (id: string) => defs.find((d) => d.id === id)!;
    expect(byId('caldo_primordial').unlocks).toContain('power:seed_life');
    expect(byId('entre_las_estrellas').unlocks).toContain('power:bless');
  });

  it('recuentos de planetas con vida y civilizaciones', () => {
    const r = calm();
    const { world } = withCiv(r);
    expect(countOf(world, 'planets_with_life')).toBe(1);
    expect(countOf(world, 'civs')).toBe(1);
    expect(countOf(world, 'desconocido')).toBe(0);
  });
});
