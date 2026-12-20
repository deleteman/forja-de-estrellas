// Perfil de las personas (fase 11, hito 5): rasgos de data/traits.json, que cambian sus
// puntuaciones; acciones como comandos que se deshacen dejando todo igual; notables guardados que
// vuelven al poblarse el pueblo; y una partida de la fase 10 (versión 16) que carga.
import { describe, expect, it } from 'vitest';
import { rules } from '../src/rules/config';
import { settlementLayout, type SettlementInput } from '../src/rules/settlementLayout';
import {
  needRate,
  rollTraits,
  stateBias,
  TRAITS,
  traitOf,
  withTrait,
  type TraitsData,
} from '../src/rules/traits';
import { seededRandom } from '../src/rules/names';
import { deathYear, lifeAt, lifeExpectancy, lifeSlot } from '../src/rules/lifespan';
import { RACES } from '../src/rules/races';
import { actionOf, PERSON_ACTIONS, personCommand } from '../src/sim/people/actions';
import { Crowd, type CrowdInput } from '../src/sim/people/crowd';
import { findNotable } from '../src/sim/people/notables';
import { moodOf, relationsOf } from '../src/sim/people/profile';
import { createWorld } from '../src/sim/world';
import { AchievementTracker } from '../src/achievements/tracker';
import { deserialize, MIGRATIONS, serialize } from '../src/save/serialize';

const stages = rules.life.stages.map((st) => st.id);
const civStages = stages.slice(stages.indexOf(rules.life.civFrom));
const COLS = 40;
const people = rules.surface.people;

function plan(stage = 'metals') {
  const center = 10 * COLS + 20;
  const tiles: number[] = [];
  for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) tiles.push(center + dj * COLS + di);
  const input: SettlementInput = {
    tile: center,
    tiles,
    cols: COLS,
    rows: 20,
    isLand: () => true,
    stage,
    stageIds: stages,
    rel: civStages.indexOf(stage),
    race: 'human',
    seed: 1234,
    planetId: 7,
  };
  return settlementLayout(input, rules.surface.settlement);
}

function crowd(over: Partial<CrowdInput> = {}): Crowd {
  const c = new Crowd({
    plan: plan(),
    seed: 1234,
    planetId: 7,
    race: 'human',
    stage: 'metals',
    people,
    hop: rules.surface.hop,
    ...over,
  });
  c.setActive(12);
  return c;
}

/** Lo que se puede cambiar de cada persona, para comparar antes y después. */
function editable(c: Crowd) {
  return c.people.map((p) => ({
    traits: [...p.traits],
    job: p.job.id,
    leader: p.leader,
    exLeader: p.exLeader,
    mood: p.mood,
    inspired: p.inspired,
    needs: { ...p.needs },
    history: p.history.map((h) => ({ ...h })),
  }));
}

describe('rasgos (data/traits.json)', () => {
  it('cada rasgo tiene nombre, explicación y un contrario que existe y le corresponde', () => {
    for (const t of TRAITS.traits) {
      expect(t.label, t.id).toBeTruthy();
      expect(t.about, t.id).toBeTruthy();
      if (t.opposite) expect(traitOf(t.opposite)?.opposite, t.id).toBe(t.id);
    }
  });

  it('se nace con perPerson rasgos, sin contrarios ni los que solo da el juego (peso 0)', () => {
    const [lo, hi] = TRAITS.perPerson;
    const rnd = seededRandom(99);
    for (let n = 0; n < 200; n++) {
      const t = rollTraits(rnd);
      expect(t.length).toBeGreaterThanOrEqual(lo);
      expect(t.length).toBeLessThanOrEqual(hi);
      expect(new Set(t).size).toBe(t.length);
      for (const id of t) {
        expect(traitOf(id)!.weight).toBeGreaterThan(0);
        expect(t).not.toContain(traitOf(id)!.opposite);
      }
    }
  });

  it('poner un rasgo quita su contrario y no pasa del máximo', () => {
    expect(withTrait(['coward', 'loner'], 'brave')).toEqual(['loner', 'brave']);
    const max = TRAITS.perPerson[1];
    const full = ['brave', 'loner', 'devout'].slice(0, max);
    const after = withTrait(full, 'clever');
    expect(after.length).toBe(max);
    expect(after.at(-1)).toBe('clever');
    expect(withTrait(['brave'], 'brave')).toEqual(['brave']);
  });

  it('un rasgo cambia las puntuaciones: necesidades y estados', () => {
    const data: TraitsData = {
      perPerson: [1, 2],
      traits: [
        { id: 'a', label: 'a', about: 'a', weight: 1, needs: { social: 2 }, states: { work: 0.3 }, react: {}, personality: {} },
        { id: 'b', label: 'b', about: 'b', weight: 1, needs: { social: 1.5 }, states: { work: -0.1 }, react: {}, personality: {} },
      ],
    };
    expect(needRate([], 'social', data)).toBe(1);
    expect(needRate(['a', 'b'], 'social', data)).toBeCloseTo(3);
    expect(stateBias(['a', 'b'], 'work', data)).toBeCloseTo(0.2);
    expect(stateBias(['a'], 'sleep', data)).toBe(0);
  });

  it('en la multitud, alguien incansable trabaja más que alguien indolente', () => {
    const share = (trait: string) => {
      const c = crowd();
      for (const p of c.people) p.traits = [trait];
      const dt = 1 / people.tickHz;
      let work = 0;
      let all = 0;
      for (let n = 0, t = 0; n < 120 * people.tickHz; n++) {
        c.step((t += dt), dt, false);
        for (let i = 0; i < c.active; i++) {
          all++;
          if (c.people[i]!.state?.id === 'work') work++;
        }
      }
      return work / all;
    };
    expect(share('tireless')).toBeGreaterThan(share('idle'));
  });

  it('las personas tienen sus rasgos y su edad, con su semilla', () => {
    const a = crowd();
    const b = crowd();
    a.people.forEach((p, i) => {
      expect(p.traits).toEqual(b.people[i]!.traits);
      expect(p.age).toBe(b.people[i]!.age);
      expect(p.age).toBeGreaterThanOrEqual(people.adultAge);
      const most = lifeExpectancy(people, 'metals') * (1 + people.lifeSpread);
      expect(p.age).toBeLessThanOrEqual(most);
      expect(p.traits.length).toBeGreaterThanOrEqual(TRAITS.perPerson[0]);
    });
  });
});

describe('perfil', () => {
  it('el ánimo baja con las necesidades y sube con lo que se le suma, entre 0 y 1', () => {
    expect(moodOf({ needs: { a: 0, b: 0 }, mood: 0 })).toBe(1);
    expect(moodOf({ needs: { a: 1, b: 0 }, mood: 0 })).toBeCloseTo(0.5);
    expect(moodOf({ needs: { a: 1, b: 0 }, mood: 0.2 })).toBeCloseTo(0.7);
    expect(moodOf({ needs: { a: 1, b: 1 }, mood: -1 })).toBe(0);
  });

  it('familia = su casa; amigos y rivales siempre los mismos y nunca ella misma', () => {
    const c = crowd();
    const p = c.people[0]!;
    const r1 = relationsOf(c, p).map((r) => [r.kind, r.person.index]);
    const r2 = relationsOf(c, p).map((r) => [r.kind, r.person.index]);
    expect(r1).toEqual(r2);
    for (const r of relationsOf(c, p)) {
      expect(r.person).not.toBe(p);
      if (r.kind === 'family') expect(r.person.home).toBe(p.home);
    }
    p.traits = [];
    const friends = relationsOf(c, p).filter((r) => r.kind === 'friend').length;
    p.traits = ['kind'];
    expect(relationsOf(c, p).filter((r) => r.kind === 'friend').length).toBeGreaterThanOrEqual(
      Math.min(friends + 1, c.people.length - 1),
    );
  });
});

describe('acciones del perfil (comandos)', () => {
  const argFor = (id: string, c: Crowd) =>
    id === 'trait' ? 'brave' : id === 'job' ? c.jobs.find((j) => j.id !== c.people[0]!.job.id)?.id : undefined;

  it('cada acción cambia algo, lo apunta en la historia y deshacer deja todo igual', () => {
    for (const action of PERSON_ACTIONS) {
      const world = createWorld(rules, 1);
      const c = crowd();
      const p = c.people[0]!;
      p.traits = ['coward'];
      c.people[3]!.leader = true;
      const before = editable(c);
      const cmd = personCommand(action, { world, crowd: c, person: p }, argFor(action.id, c));
      cmd.apply();
      expect(editable(c), action.id).not.toEqual(before);
      expect(p.history.at(-1)?.text, action.id).toBeTruthy();
      expect(findNotable(world.notables, 7, c.tile, p.index, p.gen), action.id).toBeDefined();
      cmd.undo();
      expect(editable(c), action.id).toEqual(before);
      expect(world.notables, action.id).toEqual([]);
    }
  });

  it('un pueblo tiene una sola líder', () => {
    const world = createWorld(rules, 1);
    const c = crowd();
    const leader = actionOf('leader')!;
    personCommand(leader, { world, crowd: c, person: c.people[0]! }).apply();
    personCommand(leader, { world, crowd: c, person: c.people[1]! }).apply();
    expect(c.people.filter((p) => p.leader).map((p) => p.index)).toEqual([1]);
    expect(world.notables.filter((n) => n.leader).map((n) => n.index)).toEqual([1]);
  });

  it('bendecir y maldecir mueven el ánimo con los números de rules.json', () => {
    const world = createWorld(rules, 1);
    const c = crowd();
    const p = c.people[0]!;
    const mood = p.mood;
    personCommand(actionOf('bless')!, { world, crowd: c, person: p }).apply();
    expect(p.mood).toBeCloseTo(mood + people.actions.bless.mood);
    personCommand(actionOf('curse')!, { world, crowd: c, person: p }).apply();
    expect(p.mood).toBeCloseTo(mood + people.actions.bless.mood + people.actions.curse.mood);
  });

  it('la historia no pasa de historyMax', () => {
    const world = createWorld(rules, 1);
    const c = crowd();
    const p = c.people[0]!;
    for (let n = 0; n < people.historyMax + 5; n++)
      personCommand(actionOf('bless')!, { world, crowd: c, person: p }).apply();
    expect(p.history.length).toBe(people.historyMax);
  });
});

describe('notables guardados', () => {
  it('al poblarse otra vez el pueblo, la persona de su número vuelve con lo que se le cambió', () => {
    const world = createWorld(rules, 1);
    const c = crowd();
    const p = c.people[2]!;
    personCommand(actionOf('trait')!, { world, crowd: c, person: p }, 'brave').apply();
    personCommand(actionOf('leader')!, { world, crowd: c, person: p }).apply();
    const again = crowd({ notables: world.notables });
    const q = again.people[2]!;
    expect(q.name).toBe(p.name);
    expect(q.traits).toEqual(p.traits);
    expect(q.leader).toBe(true);
    expect(q.history).toEqual(p.history);
    // Las demás, como siempre.
    expect(again.people[1]!.traits).toEqual(c.people[1]!.traits);
  });

  it('se guardan y se cargan con la partida', () => {
    const world = createWorld(rules, 1);
    const c = crowd();
    personCommand(actionOf('inspire')!, { world, crowd: c, person: c.people[0]! }).apply();
    const tracker = new AchievementTracker([], { count: () => 0, state: () => 0 }).toState();
    const loaded = deserialize(serialize(world, tracker, 0, 1), rules)!;
    expect(loaded.world.notables).toEqual(world.notables);
  });

  it('una partida de la fase 10 (versión 16) carga, sin notables', () => {
    const world = createWorld(rules, 1);
    const tracker = new AchievementTracker([], { count: () => 0, state: () => 0 }).toState();
    const raw = JSON.parse(serialize(world, tracker, 0, 1));
    raw.version = 16;
    delete raw.world.notables;
    expect(MIGRATIONS[16]).toBeDefined();
    const loaded = deserialize(JSON.stringify(raw), rules)!;
    expect(loaded).not.toBeNull();
    expect(loaded.world.notables).toEqual([]);
  });
});

describe('ficha de la persona', async () => {
  const { PersonCard, pickOptions, personCardRect, CARD_W } = await import(
    '../src/render/ui/personCard'
  );
  const { VIEW_H, VIEW_W } = await import('../src/render/screen');
  const { sideButtonsX } = await import('../src/render/ui/hud');

  it('cabe en la pantalla: retrato, datos, ánimo, relaciones, historia y dos filas de botones', () => {
    const r = personCardRect();
    expect(r.x).toBeGreaterThanOrEqual(0);
    expect(r.w).toBe(CARD_W);
    expect(r.x + r.w).toBeLessThanOrEqual(VIEW_W);
    // No la tapa la columna de botones de la derecha (se dibuja después).
    expect(r.x + r.w).toBeLessThan(sideButtonsX());
    // Ni tapa la columna de la izquierda (Atrás, Historia, Vida: 2 + 50).
    expect(r.x).toBeGreaterThan(52);
    expect(r.y + r.h).toBeLessThanOrEqual(VIEW_H);
    // 36 de retrato + rasgos, ánimo, 2 filas de necesidades, 2 de relaciones, historia (2 líneas)
    // y los botones (2 × 32 + márgenes).
    const content = 36 + 10 + 8 + 18 + 16 + 2 + 8 + 16;
    expect(r.h).toBeGreaterThanOrEqual(content + 2 * 32 + 2 + 2 * 4);
  });

  it('ofrece los rasgos que no tiene (nunca los del fogonazo) y los otros oficios de su etapa', () => {
    const c = crowd();
    const p = c.people[0]!;
    p.traits = ['brave'];
    const card = new PersonCard(c, p, 1);
    card.picking = 'trait';
    const ids = pickOptions(card).map((o) => o.id);
    expect(ids).not.toContain('brave');
    expect(ids).not.toContain('starlit');
    expect(ids).toContain('clever');
    card.picking = 'job';
    expect(pickOptions(card).map((o) => o.id)).not.toContain(p.job.id);
  });

  it('hacer y deshacer desde la ficha', () => {
    const world = createWorld(rules, 1);
    const c = crowd();
    const p = c.people[0]!;
    p.traits = ['coward'];
    const card = new PersonCard(c, p, 1);
    card.picking = 'trait';
    expect(card.run(world, actionOf('trait')!, 5, 'brave')).toBe(true);
    expect(p.traits).toContain('brave');
    expect(card.picking).toBeNull();
    // Lo que no se puede (ya lo tiene) no se hace ni queda para deshacer.
    expect(card.run(world, actionOf('trait')!, 6, 'brave')).toBe(false);
    expect(card.done.length).toBe(1);
    expect(card.undo()).toBe(true);
    expect(p.traits).toEqual(['coward']);
    expect(world.notables).toEqual([]);
    expect(card.undo()).toBe(false);
  });
});

describe('marca en el mapa y respuesta de los botones', async () => {
  const { personMark } = await import('../src/render/surface/people');
  const { PersonCard } = await import('../src/render/ui/personCard');

  it('la líder lleva su marca, quien el jugador cambió la suya, y deshacer la quita', () => {
    const world = createWorld(rules, 1);
    const c = crowd();
    const p = c.people[0]!;
    expect(personMark(p)).toBeNull();
    const card = new PersonCard(c, p, 1);
    card.run(world, actionOf('bless')!, 1);
    expect(personMark(p)).toBe('notable');
    card.run(world, actionOf('leader')!, 2);
    expect(personMark(p)).toBe('leader');
    card.undo(3);
    card.undo(4);
    expect(personMark(p)).toBeNull();
  });

  it('el botón que aplicó algo brilla un momento', () => {
    const world = createWorld(rules, 1);
    const c = crowd();
    const card = new PersonCard(c, c.people[0]!, 1);
    card.run(world, actionOf('inspire')!, 10);
    expect(card.glowing('inspire', 10.5)).toBe(true);
    expect(card.glowing('bless', 10.5)).toBe(false);
    expect(card.glowing('inspire', 100)).toBe(false);
    card.undo(20);
    expect(card.glowing('undo', 20.5)).toBe(true);
  });
});

describe('vida y muerte (generaciones derivadas)', () => {
  it('la esperanza de vida sale de la etapa × la raza, y cada etapa la tiene', () => {
    for (const st of civStages) expect(people.lifespan[st], st).toBeGreaterThan(people.adultAge);
    const grey = RACES.races.find((r) => r.id === 'grey')!;
    expect(lifeExpectancy(people, 'metals', grey.lifespan)).toBeCloseTo(
      people.lifespan.metals! * grey.lifespan!,
    );
    for (const r of RACES.races) expect(r.lifespan, r.id).toBeGreaterThan(0);
  });

  it('en un sitio, la edad sube con el año y al llegar a su vida pasa a la generación siguiente', () => {
    const slot = lifeSlot(people, 'metals', 1, 42);
    const a = lifeAt(slot, 1000, people.adultAge);
    const b = lifeAt(slot, 1010, people.adultAge);
    if (b.gen === a.gen) expect(b.age - a.age).toBeCloseTo(10);
    const dies = deathYear(slot, a.gen);
    expect(lifeAt(slot, dies - 0.01, people.adultAge).gen).toBe(a.gen);
    expect(lifeAt(slot, dies + 0.01, people.adultAge).gen).toBe(a.gen + 1);
    expect(lifeAt(slot, dies + 0.01, people.adultAge).age).toBeCloseTo(people.adultAge, 1);
    // Cada vida dura la esperanza ± lifeSpread.
    const life = slot.span + people.adultAge;
    expect(life).toBeGreaterThanOrEqual(people.lifespan.metals! * (1 - people.lifeSpread) - 1e-9);
    expect(life).toBeLessThanOrEqual(people.lifespan.metals! * (1 + people.lifeSpread) + 1e-9);
  });

  it('en la multitud, la edad avanza con el año del mundo', () => {
    const c = crowd({ year: 5000 });
    // Sin cambiar de generación, cada año más es un año más (quien muere en medio, se salta).
    let grew = 0;
    for (let year = 5001; year <= 5005; year++) {
      const before = c.people.map((q) => ({ q, age: q.age }));
      c.setYear(year);
      for (const { q, age } of before) {
        if (!c.alive(q)) continue;
        expect(q.age - age).toBeGreaterThanOrEqual(0);
        expect(q.age - age).toBeLessThanOrEqual(1);
        grew += q.age - age;
      }
    }
    expect(grew).toBeGreaterThan(0);
  });

  it('al pasar mucho tiempo mueren todos y los sustituye otra gente en el mismo sitio', () => {
    const c = crowd({ year: 5000 });
    const old = [...c.people];
    const dead = c.setYear(5000 + 10 * people.lifespan.metals!);
    expect(dead.length).toBe(old.length);
    c.people.forEach((q, i) => {
      expect(q).not.toBe(old[i]);
      expect(c.alive(old[i]!)).toBe(false);
      expect(q.gen).toBeGreaterThan(old[i]!.gen);
      expect(q.cell).toBe(old[i]!.cell);
      expect(q.inside).toBe(old[i]!.inside);
    });
    // Misma semilla y mismo año: la misma gente.
    const again = crowd({ year: 5000 + 10 * people.lifespan.metals! });
    expect(again.people.map((q) => q.name)).toEqual(c.people.map((q) => q.name));
  });

  it('un notable vive su vida; muerto, su sitio no hereda el mando ni su historia (solo el linaje)', () => {
    const world = createWorld(rules, 1);
    const c = crowd({ year: 5000 });
    const p = c.people[0]!;
    personCommand(actionOf('leader')!, { world, crowd: c, person: p }).apply();
    expect(world.notables[0]!.gen).toBe(p.gen);
    const later = crowd({ year: 5000 + 10 * people.lifespan.metals!, notables: world.notables });
    expect(later.people[0]!.leader).toBe(false);
    // Lo único que le puede llegar es de quién desciende (hito 8, tests/lineage.test.ts).
    expect(later.people[0]!.history.every((h) => h.text.startsWith('Desciende de'))).toBe(true);
  });

  it('la ficha de alguien que murió lo dice y no deja hacerle nada', async () => {
    const { PersonCard } = await import('../src/render/ui/personCard');
    const world = createWorld(rules, 1);
    const c = crowd({ year: 5000 });
    const card = new PersonCard(c, c.people[0]!, 1);
    expect(card.alive).toBe(true);
    c.setYear(5000 + 10 * people.lifespan.metals!);
    expect(card.alive).toBe(false);
    expect(card.run(world, actionOf('bless')!, 1)).toBe(false);
  });
});

describe('el año de la gente', () => {
  it('la historia se fecha con el año de la multitud (con los años pendientes), no con world.year', () => {
    const world = createWorld(rules, 1);
    world.year = 5000;
    const c = crowd({ year: 5000 });
    c.setYear(5003.5);
    const p = c.people[0]!;
    personCommand(actionOf('bless')!, { world, crowd: c, person: p }).apply();
    expect(p.history.at(-1)!.year).toBe(5003.5);
  });
});

describe('cambio de líder', () => {
  it('la anterior pierde el mando y su ánimo extra, queda como exlíder y su historia lo cuenta', () => {
    const world = createWorld(rules, 1);
    const c = crowd();
    const [a, b] = [c.people[0]!, c.people[1]!];
    const leader = actionOf('leader')!;
    const mood0 = a.mood;
    personCommand(leader, { world, crowd: c, person: a }).apply();
    expect(a.mood).toBeCloseTo(mood0 + people.actions.leader.mood);
    personCommand(leader, { world, crowd: c, person: b }).apply();
    expect(a.leader).toBe(false);
    expect(a.exLeader).toBe(true);
    expect(a.mood).toBeCloseTo(mood0);
    expect(a.history.at(-1)!.text).toContain(b.name);
    expect(a.history.at(-1)!.text).toContain('Perdió el mando');
    // Su notable lo guarda igual.
    const n = findNotable(world.notables, 7, c.tile, a.index, a.gen)!;
    expect(n.exLeader).toBe(true);
    expect(n.leader).toBe(false);
    expect(n.history.at(-1)!.text).toContain('Perdió el mando');
  });

  it('volver a hacerla líder le quita lo de exlíder; deshacer lo deja todo como estaba', () => {
    const world = createWorld(rules, 1);
    const c = crowd();
    const [a, b] = [c.people[0]!, c.people[1]!];
    const leader = actionOf('leader')!;
    personCommand(leader, { world, crowd: c, person: a }).apply();
    const before = editable(c);
    const notables = JSON.stringify(world.notables);
    const cmd = personCommand(leader, { world, crowd: c, person: b });
    cmd.apply();
    cmd.undo();
    expect(editable(c)).toEqual(before);
    expect(JSON.stringify(world.notables)).toBe(notables);
    personCommand(leader, { world, crowd: c, person: b }).apply();
    personCommand(leader, { world, crowd: c, person: a }).apply();
    expect(a.leader).toBe(true);
    expect(a.exLeader).toBe(false);
    expect(b.exLeader).toBe(true);
  });

  it('la líder que no está a la vista también pierde el mando; la que murió siendo líder, no', () => {
    const world = createWorld(rules, 1);
    const c = crowd({ year: 5000 });
    const far = c.people[5]!;
    personCommand(actionOf('leader')!, { world, crowd: c, person: far }).apply();
    // Otra multitud del mismo pueblo, con solo 2 a la vista: la líder (número 5) no se ve.
    const other = new Crowd({
      plan: c.paths.plan,
      seed: 1234,
      planetId: 7,
      race: 'human',
      stage: 'metals',
      people,
      hop: rules.surface.hop,
      notables: world.notables,
      year: 5000,
    });
    other.setActive(2);
    personCommand(actionOf('leader')!, { world, crowd: other, person: other.people[0]! }).apply();
    const n = findNotable(world.notables, 7, c.tile, 5, far.gen)!;
    expect(n.leader).toBe(false);
    expect(n.exLeader).toBe(true);
    expect(n.mood).toBeCloseTo(far.mood - people.actions.leader.mood);
    // Mucho después, la que murió siendo líder no pierde nada.
    const late = crowd({ year: 5000 + 10 * people.lifespan.metals!, notables: world.notables });
    late.setActive(2);
    const dead = world.notables.find((x) => x.index === 0)!;
    personCommand(actionOf('leader')!, { world, crowd: late, person: late.people[1]! }).apply();
    expect(dead.leader).toBe(true);
    expect(dead.exLeader).toBe(false);
  });
});
