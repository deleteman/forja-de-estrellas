// Fase 4, sesión 2: catástrofes, expansión, guerras, vecinas, poderes de vida y sus logros.
import { describe, expect, it } from 'vitest';
import achievementsJson from '../data/achievements.json';
import { AchievementTracker, type AchievementDef } from '../src/achievements/tracker';
import { mayErase } from '../src/input/powers/confirm';
import type { PowerEnv } from '../src/input/powers/types';
import { rules } from '../src/rules/config';
import type { Rules } from '../src/rules/config';
import { COMPOSITION_LENGTH } from '../src/rules/groups';
import { stageIndex } from '../src/rules/life';
import { deserialize, serialize } from '../src/save/serialize';
import type { Body } from '../src/sim/bodies';
import { createCiv, type Civ } from '../src/sim/civ';
import { countOf } from '../src/sim/counts';
import type { SimEvent } from '../src/sim/events';
import { startLife, updateLife } from '../src/sim/life';
import { blessPlanet, cursePlanet, fireGrb, plaguePlanet, seedLife } from '../src/sim/lifePowers';
import { formPlanets, reclassify, throwIntoBlackHole, type Planet } from '../src/sim/planets';
import { addStar, createWorld, drainEvents, emit, step, type World } from '../src/sim/world';

const ALL_NEEDED = [1, 6, 7, 8, 13, 14, 15, 16, 22, 26, 29, 47, 50, 57, 78, 79, 92];

/** Reglas sin azar de colapso ni de autodestrucción, y sin que las civilizaciones suban solas. */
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

function star(world: World, x = 40, y = 30, mass = 1): Body {
  const composition = new Array<number>(COMPOSITION_LENGTH).fill(0);
  composition[0] = 70;
  composition[3] = 2;
  composition[4] = 2;
  return addStar(world, { mass, x, y, composition }, rules);
}

/** Un planeta rocoso con agua a `distance` UA; templado a 1 UA de un Sol. */
function planet(world: World, host: Body, distance = 1): Planet {
  const p = formPlanets(world, rules, host, 1)[0]!;
  p.cls = 'rocky';
  p.distance = distance;
  p.bars = { iron: 0.2, rock: 0.4, water: 0.3, gases: 0.05, carbon: 0.05 };
  p.elements = [...ALL_NEEDED];
  reclassify(world, rules, p, host);
  drainEvents(world);
  return p;
}

/** Una civilización en la etapa dada que no sube sola. */
function civAt(world: World, host: Body, stage: string, distance = 1): { civ: Civ; p: Planet } {
  const p = planet(world, host, distance);
  startLife(world, p, host);
  const civ = createCiv(world, rules, p, host)!;
  // Raza neutra (humanoides): sus sesgos se prueban en races.test.ts.
  civ.race = 'human';
  civ.stage = stageIndex(stage, rules);
  civ.stageYears = -1e12;
  p.life!.stage = civ.stage;
  drainEvents(world);
  return { civ, p };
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

const find = (events: SimEvent[], type: string) => events.find((e) => e.type === type);
const types = (events: SimEvent[]) => events.map((e) => e.type);

describe('supernova cercana', () => {
  it('a 3 celdas o menos extingue los microbios', () => {
    const world = createWorld(rules, 1);
    const s = star(world);
    const p = planet(world, s);
    startLife(world, p, s);
    emit(world, { type: 'supernova', x: s.x + 2, y: s.y });
    const events = pass(world, calm(), 10);
    expect(find(events, 'life_ended')).toMatchObject({ cause: 'supernova', stage: 'microbes' });
    expect(p.life).toBeNull();
  });

  it('fuera del radio no pasa nada', () => {
    const world = createWorld(rules, 1);
    const s = star(world);
    const p = planet(world, s);
    startLife(world, p, s);
    emit(world, { type: 'supernova', x: s.x + 4, y: s.y });
    pass(world, calm(), 10);
    expect(p.life).not.toBeNull();
  });

  it('una civilización espacial sobrevive (Supervivientes); una atómica no', () => {
    const world = createWorld(rules, 1);
    const a = star(world, 20, 20);
    const b = star(world, 60, 20);
    const spacefaring = civAt(world, a, 'space');
    const atomic = civAt(world, b, 'atom');
    emit(world, { type: 'supernova', x: a.x + 1, y: a.y });
    emit(world, { type: 'supernova', x: b.x + 1, y: b.y });
    const events = pass(world, calm(), 10);
    expect(find(events, 'life_survived')).toMatchObject({
      cause: 'supernova',
      civId: spacefaring.civ.id,
    });
    expect(spacefaring.p.life).not.toBeNull();
    expect(atomic.p.life).toBeNull();
    expect(find(events, 'civ_died')).toMatchObject({ id: atomic.civ.id, cause: 'supernova' });
  });
});

describe('fogonazos de enana roja', () => {
  /** Fogonazos casi seguros en cada comprobación, y que siempre matan (aquí se prueba eso). */
  const flaring = calm((r) => {
    r.stars.flare.everyMyMin = 0.001;
    r.stars.flare.everyMyMax = 0.001;
    r.stars.flare.killChance = 1;
  });

  it('matan a los microbios a 0,3 UA o menos', () => {
    const world = createWorld(rules, 1);
    const s = star(world, 40, 30, 0.3);
    const p = planet(world, s, 0.13);
    startLife(world, p, s);
    const events = pass(world, flaring, 10);
    expect(types(events)).toContain('flare');
    expect(find(events, 'life_ended')).toMatchObject({ cause: 'flare' });
  });

  it('a una civilización no le hacen nada', () => {
    const world = createWorld(rules, 1);
    const s = star(world, 40, 30, 0.3);
    const { p } = civAt(world, s, 'tribes', 0.13);
    pass(world, flaring, 30);
    expect(p.life).not.toBeNull();
  });

  it('una estrella como el Sol no tiene fogonazos', () => {
    const world = createWorld(rules, 1);
    const s = star(world);
    const p = planet(world, s);
    startLife(world, p, s);
    expect(types(pass(world, flaring, 30))).not.toContain('flare');
  });
});

describe('estallido de rayos gamma', () => {
  it('esteriliza los planetas de la estrella que cruza, al momento', () => {
    const world = createWorld(rules, 1);
    const s = star(world, 40, 30);
    const { p } = civAt(world, s, 'interstellar');
    expect(fireGrb(world, rules, 10, 30, 1, 0)).toBe(true);
    const events = drainEvents(world);
    expect(types(events)).toContain('grb_fired');
    expect(find(events, 'life_ended')).toMatchObject({ cause: 'grb' });
    expect(p.life).toBeNull();
    expect(world.civs).toHaveLength(0);
  });

  it('apuntando hacia otro lado no le pasa nada', () => {
    const world = createWorld(rules, 1);
    const s = star(world, 40, 30);
    const { p } = civAt(world, s, 'tribes');
    fireGrb(world, rules, 10, 30, -1, 0);
    fireGrb(world, rules, 10, 30, 0, 1);
    expect(p.life).not.toBeNull();
    expect(fireGrb(world, rules, 10, 30, 0, 0)).toBe(false);
  });

  it('también impide que aparezca la vida durante un tiempo', () => {
    const world = createWorld(rules, 1);
    const s = star(world, 40, 30);
    const p = planet(world, s);
    pass(world, calm(), 400);
    fireGrb(world, rules, 10, 30, 1, 0);
    pass(world, calm(), 200);
    expect(p.life).toBeNull();
  });
});

describe('planetas que desaparecen', () => {
  it('tirar al agujero un planeta con civilización acaba con su vida y con ella', () => {
    const world = createWorld(rules, 1);
    const s = star(world, 40, 30);
    addStar(world, { mass: 10, x: 80, y: 30, phase: 'black_hole' }, rules);
    const { p, civ } = civAt(world, s, 'industrial');
    expect(throwIntoBlackHole(world, p)).toBe(true);
    const events = [...drainEvents(world), ...pass(world, calm(), 10)];
    expect(find(events, 'planet_destroyed')).toMatchObject({ civId: civ.id, hasLife: true });
    expect(find(events, 'life_ended')).toMatchObject({
      cause: 'black_hole',
      stage: 'industrial',
    });
    expect(find(events, 'civ_died')).toMatchObject({ cause: 'black_hole' });
  });

  it('un agujero negro que se traga una estrella con planetas avisa (`system_swallowed`)', () => {
    const world = createWorld(rules, 1);
    const s = star(world, 40, 30);
    planet(world, s);
    addStar(world, { mass: 10, x: 40.5, y: 30, phase: 'black_hole' }, rules);
    step(world, rules);
    expect(find(drainEvents(world), 'system_swallowed')).toMatchObject({ id: s.id, planets: 1 });
  });
});

describe('expansión', () => {
  it('una civilización espacial coloniza un planeta vacío de su sistema', () => {
    const world = createWorld(rules, 1);
    const s = star(world);
    const { civ } = civAt(world, s, 'space');
    const lava = planet(world, s, 0.3);
    const events = pass(world, calm(), 10);
    expect(find(events, 'civ_claimed')).toMatchObject({ kind: 'planet', planetId: lava.id });
    expect(lava.life).toMatchObject({ civId: civ.id, origin: 'colony' });
  });

  it('una atómica todavía no coloniza', () => {
    const world = createWorld(rules, 1);
    const s = star(world);
    civAt(world, s, 'atom');
    const lava = planet(world, s, 0.3);
    pass(world, calm(), 50);
    expect(lava.life).toBeNull();
  });

  it('una interestelar lanza una nave cada 50 millones de años y reclama el sistema al llegar', () => {
    const world = createWorld(rules, 1);
    const home = star(world, 40, 30);
    const near = star(world, 48, 30);
    const far = star(world, 60, 30);
    const { civ } = civAt(world, home, 'interstellar');
    const target = planet(world, near);
    const later = planet(world, far);
    const r = calm();
    expect(types(pass(world, r, 40))).not.toContain('ship_launched');
    // A los 50: nave al más cercano (8 celdas), que tarda 8 / shipCellsPerMy millones de años.
    const launched = pass(world, r, 10);
    expect(find(launched, 'ship_launched')).toMatchObject({ starId: near.id, retarget: false });
    expect(types(launched)).not.toContain('civ_claimed');
    expect(world.ships[0]!.arriveYear - world.ships[0]!.departYear).toBeCloseTo(
      (8 / r.life.expansion.shipCellsPerMy) * 1e6,
      0,
    );
    const events = pass(world, r, 10);
    expect(find(events, 'civ_claimed')).toMatchObject({ kind: 'system', starId: near.id });
    expect(civ.systems).toEqual([home.id, near.id]);
    expect(target.life?.civId).toBe(civ.id);
    expect(world.ships).toEqual([]);
    // Sin límite de alcance: el lejano también acaba siendo suyo.
    pass(world, r, 100);
    expect(civ.systems).toContain(far.id);
    expect(later.life?.civId).toBe(civ.id);
  });

  it('salta de sistema en sistema: desde el nuevo llega más lejos', () => {
    const world = createWorld(rules, 1);
    const home = star(world, 40, 30);
    const mid = star(world, 48, 30);
    const far = star(world, 56, 30);
    const { civ } = civAt(world, home, 'interstellar');
    planet(world, mid);
    planet(world, far);
    // Dos naves de 8 celdas: salen a los 50 y a los 100 millones de años y llegan 8 después.
    pass(world, calm(), 120);
    expect(civ.systems).toEqual([home.id, mid.id, far.id]);
    expect(countOf(world, 'systems_of_biggest_civ')).toBe(3);
  });
});

describe('guerras', () => {
  function rivals(seed: number, change: (r: Rules) => void = () => {}) {
    const r = calm(change);
    const world = createWorld(rules, seed);
    const a = civAt(world, star(world, 40, 30), 'interstellar');
    const b = civAt(world, star(world, 48, 30), 'space');
    // Sale a los 50 millones de años y la nave tarda 8 en cruzar las 8 celdas.
    const events = pass(world, r, 60);
    return { world, a, b, events };
  }

  it('reclamar el sistema de otra es la guerra; gana la favorita sin sorpresa', () => {
    const { world, a, b, events } = rivals(1, (r) => (r.life.war.surprise = 0));
    expect(find(events, 'war')).toMatchObject({
      kind: 'interstellar',
      attackerId: a.civ.id,
      defenderId: b.civ.id,
      winnerId: a.civ.id,
    });
    // La perdedora solo tenía ese sistema: desaparece, y su planeta pasa a la ganadora.
    expect(find(events, 'civ_died')).toMatchObject({ id: b.civ.id, cause: 'war' });
    expect(world.civs.map((c) => c.id)).toEqual([a.civ.id]);
    expect(b.p.life?.civId).toBe(a.civ.id);
  });

  it('con sorpresa segura gana la otra y la atacante no consigue nada', () => {
    const { world, a, b, events } = rivals(1, (r) => (r.life.war.surprise = 1));
    expect(find(events, 'war')).toMatchObject({ winnerId: b.civ.id, loserId: a.civ.id });
    expect(world.civs).toHaveLength(2);
    expect(a.civ.systems).toHaveLength(1);
  });

  it('la misma guerra con la misma semilla acaba igual', () => {
    const winner = (seed: number) => find(rivals(seed).events, 'war')!.winnerId;
    for (const seed of [1, 2, 3, 99]) expect(winner(seed)).toBe(winner(seed));
  });

  it('no ataca a sus aliadas', () => {
    const r = calm();
    const world = createWorld(rules, 1);
    const a = civAt(world, star(world, 40, 30), 'interstellar');
    const b = civAt(world, star(world, 48, 30), 'space');
    a.civ.allies.push(b.civ.id);
    expect(types(pass(world, r, 100))).not.toContain('war');
  });
});

describe('vecinas en el mismo sistema', () => {
  function neighbors(change: (r: Rules) => void) {
    const world = createWorld(rules, 1);
    const s = star(world);
    const a = civAt(world, s, 'electronic', 1);
    const b = civAt(world, s, 'industrial', 1.1);
    const events = pass(world, calm(change), 10);
    return { world, a, b, events };
  }

  it('al nacer la segunda cuenta como Vecinos', () => {
    const world = createWorld(rules, 1);
    const s = star(world);
    const p1 = planet(world, s, 1);
    const p2 = planet(world, s, 1.1);
    startLife(world, p1, s);
    startLife(world, p2, s);
    createCiv(world, rules, p1, s);
    createCiv(world, rules, p2, s);
    const born = drainEvents(world).filter((e) => e.type === 'civ_born');
    expect(born.map((e) => e.neighbors)).toEqual([false, true]);
  });

  it('se detectan en Electrónica y se alían', () => {
    const { a, b, events } = neighbors((r) => (r.life.war.allianceChance = 1));
    expect(find(events, 'alliance')).toMatchObject({ ids: [a.civ.id, b.civ.id] });
    expect(a.civ.allies).toEqual([b.civ.id]);
  });

  it('o pelean: la perdedora pierde su planeta y, si no tenía otro, desaparece', () => {
    const { world, a, b, events } = neighbors((r) => {
      r.life.war.allianceChance = 0;
      r.life.war.surprise = 0;
    });
    expect(find(events, 'war')).toMatchObject({ kind: 'neighbors', winnerId: a.civ.id });
    expect(world.civs.map((c) => c.id)).toEqual([a.civ.id]);
    expect(b.p.life?.civId).toBe(a.civ.id);
  });

  it('solo se encuentran una vez', () => {
    const { world } = neighbors((r) => (r.life.war.allianceChance = 1));
    expect(types(pass(world, calm(), 100))).not.toContain('alliance');
  });
});

describe('poderes de vida', () => {
  it('Sembrar vida en una Tierra la deja viva; en un mundo sin agua, mueren', () => {
    const world = createWorld(rules, 1);
    const s = star(world);
    const good = planet(world, s);
    const dry = planet(world, s, 1.05);
    dry.bars = { iron: 0.5, rock: 0.5, water: 0, gases: 0, carbon: 0 };
    reclassify(world, rules, dry, s);
    expect(seedLife(world, rules, good)).toBe('ok');
    expect(good.life?.origin).toBe('seeded');
    expect(seedLife(world, rules, good)).toBe('has_life');
    expect(seedLife(world, rules, dry)).toBe('died');
    expect(find(drainEvents(world), 'life_ended')).toMatchObject({ cause: 'hostile' });
  });

  it('Ícaro: vida sembrada junto a una gigante azul muere con su estrella', () => {
    const world = createWorld(rules, 1);
    const s = star(world, 40, 30, 10);
    const p = planet(world, s, 56);
    expect(seedLife(world, rules, p)).toBe('ok');
    s.phase = 'neutron_star';
    const events = pass(world, calm(), 10);
    expect(find(events, 'life_ended')).toMatchObject({ hostType: 'blue_giant' });
  });

  it('Bendecir sube una etapa si tiene los elementos; Maldecir la baja', () => {
    const world = createWorld(rules, 1);
    const s = star(world);
    const { civ, p } = civAt(world, s, 'industrial');
    expect(blessPlanet(world, rules, p)).toBe('ok');
    expect(civ.stage).toBe(stageIndex('electronic', rules));
    p.elements = p.elements.filter((z) => z !== 92);
    expect(blessPlanet(world, rules, p)).toBe('cannot');
    expect(cursePlanet(world, rules, p)).toBe('ok');
    expect(civ.stage).toBe(stageIndex('industrial', rules));
    const empty = planet(world, s, 1.05);
    expect(blessPlanet(world, rules, empty)).toBe('no_civ');
  });

  it('Plaga: pierde la mitad de sus sistemas (los últimos); con uno solo, baja una etapa', () => {
    const world = createWorld(rules, 1);
    const home = star(world, 40, 30);
    const { civ, p } = civAt(world, home, 'interstellar');
    const extra = [48, 56, 64].map((x) => star(world, x, 30));
    for (const s of extra) planet(world, s);
    // Tres naves (a los 50, 100 y 150 millones de años), cada una tarda 8 en llegar.
    pass(world, calm(), 170);
    expect(civ.systems).toHaveLength(4);
    expect(plaguePlanet(world, rules, p)).toBe(2);
    expect(civ.systems).toEqual([home.id, extra[0]!.id]);
    const events = drainEvents(world);
    expect(events.filter((e) => e.type === 'life_ended' && e.cause === 'pandemic')).toHaveLength(2);

    const w2 = createWorld(rules, 2);
    const one = civAt(w2, star(w2), 'industrial');
    expect(plaguePlanet(w2, rules, one.p)).toBe(0);
    expect(one.civ.stage).toBe(stageIndex('metals', rules));
  });
});

describe('pregunta antes de borrar una civilización interestelar', () => {
  function env(world: World, answer: boolean) {
    const asked: string[] = [];
    const e = {
      world,
      rules,
      confirm: (text: string) => {
        asked.push(text);
        return answer;
      },
    } as unknown as PowerEnv;
    return { e, asked };
  }

  it('pregunta una vez; si dice que sí, no vuelve a preguntar en la partida', () => {
    const world = createWorld(rules, 1);
    const { p } = civAt(world, star(world), 'interstellar');
    const { e, asked } = env(world, true);
    expect(mayErase(e, [p])).toBe(true);
    expect(mayErase(e, [p])).toBe(true);
    expect(asked).toHaveLength(1);
    expect(world.apocalypseAsked).toBe(true);
  });

  it('si dice que no, no se hace', () => {
    const world = createWorld(rules, 1);
    const { p } = civAt(world, star(world), 'interstellar');
    const { e } = env(world, false);
    expect(mayErase(e, [p])).toBe(false);
    expect(world.apocalypseAsked).toBe(false);
  });

  it('no pregunta por civilizaciones que no son interestelares', () => {
    const world = createWorld(rules, 1);
    const { p } = civAt(world, star(world), 'space');
    const { e, asked } = env(world, false);
    expect(mayErase(e, [p])).toBe(true);
    expect(asked).toHaveLength(0);
  });
});

describe('guardado', () => {
  it('una partida de la versión 3 carga con las civilizaciones completas', () => {
    const world = createWorld(rules, 1);
    const s = star(world);
    civAt(world, s, 'space');
    const raw = JSON.parse(serialize(world, { unlocked: [], seen: [], years: {} }, 0));
    raw.version = 3;
    delete raw.world.apocalypseAsked;
    for (const c of raw.world.civs) {
      for (const k of ['systems', 'color', 'met', 'allies', 'colonyYears', 'claimYears']) {
        delete c[k];
      }
    }
    const loaded = deserialize(JSON.stringify(raw), rules)!;
    expect(loaded.world.civs[0]).toMatchObject({ systems: [s.id], met: [], allies: [] });
    expect(loaded.world.apocalypseAsked).toBe(false);
    pass(loaded.world, calm(), 20);
  });
});

describe('logros de la sesión', () => {
  const defs = achievementsJson as AchievementDef[];
  const ev = (type: string, data: Record<string, unknown> = {}, year = 0): SimEvent => ({
    type,
    year,
    ...data,
  });

  function unlocked(events: SimEvent[], counts: Record<string, number> = {}): string[] {
    const t = new AchievementTracker(defs, { count: (n) => counts[n] ?? 0, state: () => 0 });
    for (const e of events) t.onEvent(e);
    t.check();
    return t.unlockedList.map((u) => u.def.id);
  }

  it.each([
    ['icaro', [ev('life_ended', { hostType: 'hypergiant', cause: 'supernova' })]],
    ['vecinos', [ev('civ_born', { neighbors: true })]],
    ['guerra_de_las_galaxias', [ev('war', { kind: 'interstellar' })]],
    ['supervivientes', [ev('life_survived', { cause: 'supernova' })]],
    ['fin_del_mundo', [ev('planet_destroyed', { civId: 3 })]],
    ['esterilizador', [ev('life_ended', { cause: 'grb' })]],
    ['agujero_errante', [ev('system_swallowed', { planets: 2 })]],
    ['billar_cosmico', [ev('merge', {}, 0), ev('merge', {}, 500_000)]],
    ['extincion', [ev('life_ended', { cause: 'supernova' })]],
    ['apocalipsis', [ev('civ_died', { stage: 'interstellar' })]],
    ['por_fin_en_el_pasto', [ev('life_ended', { stage: 'complex', cause: 'grb' })]],
  ])('%s', (id, events) => {
    expect(unlocked(events)).toContain(id);
  });

  it('casi-logros que no cuentan', () => {
    expect(unlocked([ev('planet_destroyed', { civId: null })])).not.toContain('fin_del_mundo');
    expect(unlocked([ev('war', { kind: 'neighbors' })])).not.toContain('guerra_de_las_galaxias');
    expect(unlocked([ev('merge', {}, 0), ev('merge', {}, 2e6)])).not.toContain('billar_cosmico');
    expect(unlocked([ev('life_ended', { stage: 'microbes' })])).not.toContain(
      'por_fin_en_el_pasto',
    );
  });

  it('Imperio con 10 sistemas (y da la Plaga)', () => {
    expect(unlocked([], { systems_of_biggest_civ: 10 })).toContain('imperio');
    expect(unlocked([], { systems_of_biggest_civ: 9 })).not.toContain('imperio');
    expect(defs.find((d) => d.id === 'imperio')!.unlocks).toContain('power:plague');
  });

  it('Silencio: ninguna estrella viva después de haber nacido 20', () => {
    const born = Array.from({ length: 20 }, (_, i) => ev('star_born', {}, i * 1e6));
    expect(unlocked(born, { stars_alive: 0 })).toContain('silencio');
    expect(unlocked(born.slice(1), { stars_alive: 0 })).not.toContain('silencio');
    expect(unlocked(born, { stars_alive: 1 })).not.toContain('silencio');
  });

  it('hay 39 logros E (Bajo el fogonazo, Dios cotilla, Bajo la estrella, Linaje, Pastor, Primer paso, Panspermia, Calor prestado, Arca de piedra y Nada se pierde, ocultos; Doble atardecer; Colonos de las estrellas; Éxodo; Primera ciudad; Arquitecto de continentes; los cinco galácticos; Vida en una supertierra y Trampa de gravedad...) y 9 F, Silencio oculto', () => {
    const e = defs.filter((d) => d.category === 'E');
    expect(e).toHaveLength(39);
    expect(e.filter((d) => d.hidden).map((d) => d.id)).toEqual([
      'panspermia',
      'calor_prestado',
      'arca_de_piedra',
      'nada_se_pierde',
    ]);
    const f = defs.filter((d) => d.category === 'F');
    expect(f).toHaveLength(9);
    expect(f.filter((d) => d.hidden).map((d) => d.id)).toEqual(['silencio']);
  });
});
