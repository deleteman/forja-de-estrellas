// Linajes (fase 11, hito 8): un notable muerto deja descendientes en su sitio que heredan sus
// rasgos (cada uno con inheritChance por generación, hasta maxGenerations); su muerte va al diario
// aunque su pueblo no se vea; y los rasgos de los linajes vivos empujan la personalidad de su
// civilización, con pushPerTrait por rasgo y el tope maxPush (todo en rules.json).
import { describe, expect, it } from 'vitest';
import { rules, type Rules } from '../src/rules/config';
import { civBias, personalityOf } from '../src/rules/civs';
import { lifeAt, deathYear } from '../src/rules/lifespan';
import { raceOf } from '../src/rules/races';
import { settlementLayout, type SettlementInput } from '../src/rules/settlementLayout';
import { TRAITS, traitOf } from '../src/rules/traits';
import { journalText } from '../src/journal/text';
import { personMark } from '../src/render/surface/people';
import { actionOf, personCommand } from '../src/sim/people/actions';
import type { Civ } from '../src/sim/civ';
import { Crowd, lineageText, type CrowdInput } from '../src/sim/people/crowd';
import { glyphKey } from '../src/render/font';
import journalJson from '../data/journal.json';
import achievementsJson from '../data/achievements.json';
import { eventLeaves, matchesEvent } from '../src/achievements/conditions';
import type { AchievementDef } from '../src/achievements/tracker';
import type { SimEvent } from '../src/sim/events';
import {
  civLeans,
  inheritedTraits,
  lineageOf,
  livingLines,
  mergeTraits,
  topLean,
} from '../src/sim/people/lineage';
import { updateLineages } from '../src/sim/people/lineageUpdate';
import type { Notable } from '../src/sim/people/notables';
import { createWorld, drainEvents } from '../src/sim/world';

const people = rules.surface.people;
const lr = people.lineage;
const stages = rules.life.stages.map((st) => st.id);
const civStages = stages.slice(stages.indexOf(rules.life.civFrom));
const COLS = 40;
const SLOT = { planetId: 7, tile: 10 * COLS + 20, index: 0 };

/** Unas reglas con otros números de linaje (lo demás, igual). */
function withLineage(over: Partial<typeof lr>): Rules {
  return {
    ...rules,
    surface: { ...rules.surface, people: { ...people, lineage: { ...lr, ...over } } },
  };
}

function plan() {
  const center = SLOT.tile;
  const tiles: number[] = [];
  for (let dj = -2; dj <= 2; dj++)
    for (let di = -2; di <= 2; di++) tiles.push(center + dj * COLS + di);
  const input: SettlementInput = {
    tile: center,
    tiles,
    cols: COLS,
    rows: 20,
    isLand: () => true,
    stage: 'metals',
    stageIds: stages,
    rel: civStages.indexOf('metals'),
    race: 'human',
    seed: 1234,
    planetId: SLOT.planetId,
  };
  return settlementLayout(input, rules.surface.settlement);
}

function crowd(over: Partial<CrowdInput> = {}): Crowd {
  const c = new Crowd({
    plan: plan(),
    seed: 1234,
    planetId: SLOT.planetId,
    race: 'human',
    stage: 'metals',
    people,
    hop: rules.surface.hop,
    civId: 3,
    ...over,
  });
  c.setActive(8);
  return c;
}

function notable(over: Partial<Notable> = {}): Notable {
  return {
    ...SLOT,
    gen: 10,
    name: 'Ana',
    traits: ['brave', 'tireless'],
    job: '',
    leader: false,
    exLeader: false,
    mood: 0,
    inspired: false,
    history: [{ year: 1, text: 'Un dios le dio el mando del pueblo' }],
    ...over,
  };
}

describe('herencia de rasgos', () => {
  it('con inheritChance 1 pasa todo; con 0, nada; más allá de maxGenerations, nada', () => {
    const all = { ...lr, inheritChance: 1 };
    expect(inheritedTraits(['brave', 'kind'], SLOT, 10, 3, all)).toEqual(['brave', 'kind']);
    expect(inheritedTraits(['brave', 'kind'], SLOT, 10, 1, { ...lr, inheritChance: 0 })).toEqual(
      [],
    );
    expect(inheritedTraits(['brave'], SLOT, 10, lr.maxGenerations + 1, all)).toEqual([]);
    expect(inheritedTraits(['brave'], SLOT, 10, lr.maxGenerations, all)).toEqual(['brave']);
  });

  it('lo perdido no vuelve: cada generación lleva una parte de la anterior, siempre la misma', () => {
    const traits = TRAITS.traits.map((t) => t.id);
    let prev = traits;
    for (let d = 1; d <= 12; d++) {
      const now = inheritedTraits(traits, SLOT, 10, d, lr);
      expect(now.every((t) => prev.includes(t))).toBe(true);
      expect(inheritedTraits(traits, SLOT, 10, d, lr)).toEqual(now);
      prev = now;
    }
    // Con tantos rasgos, a la primera generación pasa más o menos inheritChance de ellos.
    const first = inheritedTraits(traits, SLOT, 10, 1, lr).length / traits.length;
    expect(Math.abs(first - lr.inheritChance)).toBeLessThan(0.35);
  });

  it('los heredados se quedan y los propios entran detrás sin contrarios ni pasar del máximo', () => {
    const out = mergeTraits(['brave', 'kind'], ['coward', 'clever', 'loner', 'hungry']);
    expect(out.slice(0, 2)).toEqual(['brave', 'kind']);
    expect(out).not.toContain('coward');
    expect(out.length).toBeLessThanOrEqual(TRAITS.perPerson[1]);
    for (const t of out) expect(out).not.toContain(traitOf(t)?.opposite);
  });
});

describe('de quién desciende', () => {
  const all = { ...lr, inheritChance: 1 };

  it('la generación siguiente del sitio desciende del notable; la de antes y otro sitio, no', () => {
    const list = [notable()];
    const line = lineageOf(list, SLOT, 11, 0, all)!;
    expect(line).toMatchObject({ founder: 'Ana', generations: 1, traits: ['brave', 'tireless'] });
    expect(lineageOf(list, SLOT, 3, 0, all)).toBeNull();
    expect(lineageOf(list, { ...SLOT, index: 1 }, 11, 0, all)).toBeNull();
    expect(lineageOf(list, SLOT, 14, 0, all)!.generations).toBe(4);
  });

  it('la heredera de quien murió antes de tiempo también desciende de ella', () => {
    const list = [notable({ died: 500 })];
    expect(lineageOf(list, SLOT, 10, 1, all)).toMatchObject({ founder: 'Ana', generations: 1 });
  });

  it('si una descendiente fue notable a su vez, el linaje sigue viniendo de quien lo empezó', () => {
    const list = [notable(), notable({ gen: 12, name: 'Bea', traits: ['brave', 'kind'] })];
    const line = lineageOf(list, SLOT, 13, 0, all)!;
    expect(line.founder).toBe('Ana');
    expect(line.generations).toBe(3);
    // Hereda de la última (Bea), no de la primera.
    expect(line.traits).toEqual(['brave', 'kind']);
  });

  it('si no le llega ningún rasgo, el linaje se acaba', () => {
    expect(lineageOf([notable()], SLOT, 11, 0, { ...lr, inheritChance: 0 })).toBeNull();
  });
});

describe('en el pueblo', () => {
  const allPeople = { ...people, lineage: { ...lr, inheritChance: 1 } };

  it('quien entra en el sitio de un notable muerto hereda sus rasgos, su linaje y lleva su marca', () => {
    const world = createWorld(rules, 1);
    const c = crowd({ year: 5000, people: allPeople });
    const p = c.people[0]!;
    personCommand(actionOf('trait')!, { world, crowd: c, person: p }, 'brave').apply();
    const n = world.notables[0]!;
    expect(n.life).toBeDefined();
    expect(n.civId).toBe(3);
    const later = crowd({
      year: deathYear(n.life!, n.gen) + 1,
      notables: world.notables,
      people: allPeople,
    });
    const q = later.people[0]!;
    expect(q.gen).toBe(n.gen + 1);
    expect(q.lineage).toEqual({ founder: p.name, generations: 1 });
    for (const t of n.traits) expect(q.traits).toContain(t);
    expect(q.history[0]!.text).toBe(`Desciende de ${p.name}`);
    expect(personMark(q)).toBe('lineage');
    // Los demás sitios no.
    expect(later.people[1]!.lineage).toBeNull();
  });

  it('un notable de antes del hito 8 recibe el reloj de su sitio y su civilización al volver', () => {
    const c = crowd({ year: 5000 });
    const old = notable({ gen: c.people[0]!.gen, name: c.people[0]!.name });
    crowd({ year: 5000, notables: [old] });
    expect(old.life).toEqual(c.slot(0));
    expect(old.civId).toBe(3);
  });
});

describe('su muerte va al diario', () => {
  function setup(r: Rules) {
    const world = createWorld(r, 1);
    const civ = {
      id: 3,
      name: 'Orum',
      homeId: SLOT.planetId,
      personality: 'peaceful',
      race: 'human',
    };
    world.civs.push(civ as unknown as Civ);
    const life = { span: 40, offset: 0 };
    world.notables.push(notable({ life, civId: 3, gen: 2 }));
    return { world, civ: civ as unknown as Civ, life };
  }

  it('al pasar su generación, una sola vez, aunque su pueblo no se vea', () => {
    const r = withLineage({ inheritChance: 1 });
    const { world, life } = setup(r);
    updateLineages(world, r, deathYear(life, 2) - 1);
    expect(drainEvents(world).filter((e) => e.type === 'notable_died')).toEqual([]);
    updateLineages(world, r, deathYear(life, 2) + 1);
    const died = drainEvents(world).filter((e) => e.type === 'notable_died');
    expect(died).toHaveLength(1);
    expect(died[0]).toMatchObject({ name: 'Ana', heirs: true, early: false, civId: 3 });
    expect(journalText(died[0]!, r, world)).toContain('Muere Ana');
    expect(journalText(died[0]!, r, world)).toContain('un dios le dio el mando del pueblo');
    expect(journalText(died[0]!, r, world)).toContain('su linaje sigue');
    updateLineages(world, r, deathYear(life, 2) + 100);
    expect(drainEvents(world).filter((e) => e.type === 'notable_died')).toEqual([]);
  });

  it('sin rasgos que heredar, su linaje no sigue (y el diario no lo dice)', () => {
    const r = withLineage({ inheritChance: 0 });
    const { world, life } = setup(r);
    updateLineages(world, r, deathYear(life, 2) + 1);
    const e = drainEvents(world).find((x) => x.type === 'notable_died')!;
    expect(e.heirs).toBe(false);
    expect(journalText(e, r, world)).not.toContain('linaje');
  });

  it('quien murió antes de tiempo también va al diario', () => {
    const r = withLineage({ inheritChance: 1 });
    const { world } = setup(r);
    world.notables[0]!.died = 10;
    updateLineages(world, r, 11);
    expect(drainEvents(world).find((x) => x.type === 'notable_died')).toMatchObject({
      early: true,
    });
  });
});

describe('los linajes empujan a su civilización', () => {
  const push = (traits: string[]) => civLeans([{ civId: 3, traits }], rules).get(3)!;

  it('cada rasgo empuja su personalidad pushPerTrait × su peso en traits.json', () => {
    const brave = traitOf('brave')!.personality;
    const lean = push(['brave']);
    for (const [k, w] of Object.entries(brave)) expect(lean[k]).toBeCloseTo(w * lr.pushPerTrait);
  });

  it('entre todas no pasan de maxPush y guardan su proporción', () => {
    const many = Array.from({ length: 50 }, () => ({ civId: 3, traits: ['brave', 'rational'] }));
    const lean = civLeans(many, rules).get(3)!;
    const total = Object.values(lean).reduce((a, v) => a + v, 0);
    expect(total).toBeCloseTo(lr.maxPush);
    expect(lean.expansive! / lean.scientific!).toBeCloseTo(
      traitOf('brave')!.personality.expansive! / traitOf('rational')!.personality.scientific!,
    );
  });

  it('los ritmos van hacia los de esa personalidad: con el tope, maxPush del camino', () => {
    const base = civBias('peaceful', 'human', rules);
    const leaned = civBias('peaceful', 'human', rules, { expansive: lr.maxPush });
    const own = personalityOf('peaceful', rules);
    const to = personalityOf('expansive', rules);
    expect(leaned.expansionPace).toBeCloseTo(
      base.expansionPace * (1 + lr.maxPush * (to.expansionPace / own.expansionPace - 1)),
    );
    expect(leaned.alliance).toBeCloseTo(base.alliance + lr.maxPush * (to.alliance - own.alliance));
    expect(raceOf('human')).toBeDefined();
    // Sin linajes, nada cambia.
    expect(civBias('peaceful', 'human', rules, undefined)).toEqual(base);
  });

  it('la ficha y el diario lo dicen solo desde showFrom', () => {
    expect(topLean({ expansive: lr.showFrom / 2 }, rules)).toBeNull();
    expect(topLean({ expansive: lr.showFrom, scientific: lr.showFrom * 2 }, rules)).toBe(
      'scientific',
    );
  });

  it('un notable vivo empuja; muerto, empuja lo que heredó la generación de ahora', () => {
    const life = { span: 40, offset: 0 };
    const list = [notable({ life, civId: 3, gen: 2 })];
    const alive = livingLines(list, deathYear(life, 2) - 1, rules);
    expect(alive).toEqual([{ civId: 3, traits: ['brave', 'tireless'] }]);
    const r = withLineage({ inheritChance: 0 });
    expect(livingLines(list, deathYear(life, 2) + 1, r)).toEqual([]);
    expect(lifeAt(life, deathYear(life, 2) + 1, people.adultAge).gen).toBe(3);
  });

  it('updateLineages pone civ.lean y cuenta una vez hacia dónde la empujan', () => {
    const world = createWorld(rules, 1);
    const civ = {
      id: 3,
      name: 'Orum',
      homeId: SLOT.planetId,
      personality: 'peaceful',
      race: 'human',
    };
    world.civs.push(civ as unknown as Civ);
    const life = { span: 40, offset: 0 };
    world.notables.push(notable({ life, civId: 3, gen: 2, traits: ['brave', 'cruel', 'hungry'] }));
    updateLineages(world, rules, 81);
    const c = civ as unknown as Civ;
    expect(c.lean!.expansive).toBeGreaterThanOrEqual(lr.showFrom);
    expect(c.leanTop).toBe('expansive');
    const leaned = drainEvents(world).filter((e) => e.type === 'civ_leaned');
    expect(leaned).toHaveLength(1);
    expect(journalText(leaned[0]!, rules, world)).toContain(
      'Los linajes de Orum la vuelven más expansiva',
    );
    updateLineages(world, rules, 82);
    expect(drainEvents(world).filter((e) => e.type === 'civ_leaned')).toEqual([]);
  });
});

describe('los textos del linaje se pueden escribir con la fuente', () => {
  /** Los caracteres que la fuente 3×5 no tiene (glyphKey los cambia por «?»). */
  const missing = (text: string) => [...text].filter((ch) => ch !== '?' && glyphKey(ch) === '?');

  it('la línea de la historia, en todas sus formas', () => {
    expect(missing(lineageText('Luxianos', 1))).toEqual([]);
    expect(missing(lineageText('Luxianos', 2))).toEqual([]);
    expect(lineageText('Luxianos', 2)).toBe('Desciende de Luxianos (generación 2)');
  });

  it('las plantillas del diario de los linajes', () => {
    const texts = JSON.stringify(journalJson)
      .split('"')
      .filter((t) => /Muere \{name\}|Los linajes de/.test(t));
    expect(texts.length).toBeGreaterThan(0);
    for (const t of texts) expect(missing(t.replace(/\{\w+\}/g, ''))).toEqual([]);
  });
});

describe('logro Linaje: el linaje de un notable muerto llega a lastedAt generaciones', () => {
  it('se cuenta una vez, al llegar, en el diario; si el linaje se acaba antes, nunca', () => {
    const r = withLineage({ inheritChance: 1 });
    const world = createWorld(r, 1);
    // Vive 40 años por generación desde el año 0: la generación g vive de 40g a 40(g+1).
    const life = { span: 40, offset: 0 };
    world.notables.push(notable({ life, civId: 3, gen: 2 }));
    const genYear = (g: number) => g * 40 + 1;
    const lasted = () => drainEvents(world).filter((e) => e.type === 'lineage_lasted');
    updateLineages(world, r, genYear(2 + lr.lastedAt - 1));
    expect(lasted()).toHaveLength(0);
    updateLineages(world, r, genYear(2 + lr.lastedAt));
    const got = lasted();
    expect(got).toHaveLength(1);
    expect(got[0]).toMatchObject({ founder: 'Ana', generations: lr.lastedAt });
    expect(journalText(got[0]!, r, world)).toMatch(/^El linaje de Ana, de .*llega a 5 generaciones$/);
    // Una sola vez.
    updateLineages(world, r, genYear(2 + lr.lastedAt + 3));
    expect(lasted()).toHaveLength(0);
    // Sin herencia el linaje se acaba enseguida: no llega.
    const r0 = withLineage({ inheritChance: 0 });
    const w0 = createWorld(r0, 1);
    w0.notables.push(notable({ life, civId: 3, gen: 2 }));
    updateLineages(w0, r0, genYear(2 + lr.lastedAt + 1));
    expect(drainEvents(w0).filter((e) => e.type === 'lineage_lasted')).toHaveLength(0);
  });
});

describe('logros de la fase 11 (Dios cotilla, Bajo la estrella, Linaje, Pastor)', () => {
  const defs = achievementsJson as AchievementDef[];
  const def = (id: string) => defs.find((d) => d.id === id)!;
  const earns = (id: string, e: Record<string, unknown> & { type: string }) =>
    eventLeaves(def(id).when).some((leaf) => matchesEvent(leaf, { year: 0, ...e } as SimEvent));

  it('cada uno sale de su evento, con su lección', () => {
    for (const id of ['dios_cotilla', 'bajo_la_estrella', 'linaje', 'pastor']) {
      expect(def(id).lesson.length).toBeGreaterThan(10);
    }
    expect(earns('dios_cotilla', { type: 'person_opened' })).toBe(true);
    expect(earns('bajo_la_estrella', { type: 'flare_marked', trait: 'starscar' })).toBe(true);
    expect(earns('linaje', { type: 'lineage_lasted', generations: lr.lastedAt })).toBe(true);
    expect(earns('linaje', { type: 'lineage_lasted', generations: lr.lastedAt - 1 })).toBe(false);
    expect(earns('pastor', { type: 'tame_seen' })).toBe(true);
  });
});
