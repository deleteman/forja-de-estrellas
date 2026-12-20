// Reacciones de la gente (fase 11, hito 6): data/reactions.json repartido por el suscriptor del
// diario. Una prueba por reacción (volcán, meteorito, frío, calor, plaga, guerra, noche, eclipse y
// fogonazo), lo que se ve (el dibujo encima, la aurora) y lo que queda (historia, notables, la
// heredera de quien murió).
import { describe, expect, it } from 'vitest';
import { rules } from '../src/rules/config';
import { settlementLayout, type SettlementInput } from '../src/rules/settlementLayout';
import { Crowd, type CrowdInput, type Person } from '../src/sim/people/crowd';
import { ReactionFeed } from '../src/sim/people/reactionFeed';
import {
  applyReaction,
  pickResponse,
  reactionLine,
  reachesCrowd,
  reachOf,
  reactionFor,
  REACTIONS,
  type ReactionDef,
  type ReactionsData,
} from '../src/sim/people/reactions';
import { personBubble, personMark } from '../src/render/surface/people';
import { createWorld, drainEvents } from '../src/sim/world';
import type { World } from '../src/sim/state';
import type { Planet } from '../src/sim/planets';
import type { SimEvent } from '../src/sim/events';

const stages = rules.life.stages.map((st) => st.id);
const civStages = stages.slice(stages.indexOf(rules.life.civFrom));
const COLS = 40;
const PLANET = 7;
const STAR = 99;
const people = rules.surface.people;

function plan(stage: string) {
  const center = 10 * COLS + 20;
  const tiles: number[] = [];
  for (let dj = -2; dj <= 2; dj++)
    for (let di = -2; di <= 2; di++) tiles.push(center + dj * COLS + di);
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
    planetId: PLANET,
  };
  return settlementLayout(input, rules.surface.settlement);
}

function crowd(stage = 'metals', over: Partial<CrowdInput> = {}): Crowd {
  const c = new Crowd({
    plan: plan(stage),
    seed: 1234,
    planetId: PLANET,
    race: 'human',
    stage,
    people,
    hop: rules.surface.hop,
    civId: 3,
    ...over,
  });
  c.setActive(12);
  return c;
}

function world(): World {
  const w = createWorld(rules, 1);
  w.planets.push({ id: PLANET, hostId: STAR, distance: 0.1 } as Planet);
  return w;
}

const ev = (type: string, extra: Record<string, unknown> = {}): SimEvent => ({
  type,
  year: 0,
  id: PLANET,
  ...extra,
});

function reaction(id: string): ReactionDef {
  return REACTIONS.reactions.find((r) => r.id === id)!;
}

/** Corre el sim de la multitud de `from` a `to` segundos. */
function run(c: Crowd, from: number, to: number, night = false): void {
  const dt = 1 / people.tickHz;
  for (let t = from + dt; t <= to + 1e-9; t += dt) c.step(t, dt, night);
}

/** Con unos datos en los que el fogonazo siempre hace `what` a quien está fuera. */
function flareAlways(what: string): ReactionsData {
  return {
    ...REACTIONS,
    reactions: REACTIONS.reactions.map((r) =>
      r.id === 'flare'
        ? {
            ...r,
            hit: {
              ...r.hit!,
              outcomes: { kill: what, mutate_up: what, mutate_down: what, survive: what },
            },
          }
        : r,
    ),
  };
}

/** Saca a alguien a la calle (a una subcelda libre). */
function putOutside(c: Crowd, p: Person): void {
  if (!p.inside) return;
  const free = c.paths.stand.find((i) => c.occupied[i] === 0)!;
  p.inside = false;
  p.cell = free;
  c.occupied[free] = p.index + 1;
  p.state = null;
  p.phase = 'stay';
}

describe('la tabla de reacciones', () => {
  it('cada respuesta, dibujo y habilidad que se nombra existe', () => {
    for (const r of REACTIONS.reactions) {
      for (const o of r.do) {
        expect(REACTIONS.responses[o.response], `${r.id}: ${o.response}`).toBeDefined();
        if (o.ability) expect(rules.life.abilities, o.ability).toHaveProperty(o.ability);
      }
      if (r.hit) {
        for (const what of Object.values(r.hit.outcomes))
          expect(['die', 'sick', 'none'].includes(what) || what.startsWith('trait:')).toBe(true);
      }
    }
    for (const def of Object.values(REACTIONS.responses))
      expect(REACTIONS.bubbles[def.bubble], def.bubble).toBeDefined();
    expect(REACTIONS.bubbles[REACTIONS.sick.bubble]).toBeDefined();
    expect(REACTIONS.bubbles.dead).toBeDefined();
  });

  it('el anexo pide estas reacciones y cada una se ve (dibujo) y queda en la historia', () => {
    const ids = REACTIONS.reactions.map((r) => r.id);
    for (const id of [
      'volcano',
      'meteor',
      'cold',
      'heat',
      'plague',
      'war',
      'night',
      'eclipse',
      'flare',
    ])
      expect(ids).toContain(id);
    for (const r of REACTIONS.reactions) expect(r.history, r.id).toBeTruthy();
    for (const [id, def] of Object.entries(REACTIONS.responses)) expect(def.did, id).toBeTruthy();
    expect(REACTIONS.sick.did).toBeTruthy();
  });

  it('un rasgo con react 0 nunca elige esa respuesta', () => {
    const c = crowd();
    const p = c.people[0]!;
    p.traits = ['brave'];
    const r = { ...reaction('flare'), do: [{ response: 'shelter', chance: 1 }] };
    for (let salt = 0; salt < 50; salt++)
      expect(pickResponse(r, p, 'metals', rules, salt)).toBeNull();
    p.traits = [];
    expect(pickResponse(r, p, 'metals', rules, 1)).toBe('shelter');
  });
});

describe('una prueba por reacción', () => {
  const ctx = () => ({ world: world(), rules });

  it('volcán: huyen o se refugian, lo llevan encima y lo cuentan; solo a los pueblos cercanos', () => {
    const c = crowd();
    for (const p of c.people) p.traits = [];
    const r = reactionFor(ev('supervolcano', { tile: c.tile }))!;
    expect(r.id).toBe('volcano');
    applyReaction(ctx(), c, r, 0);
    for (const p of c.people.slice(0, c.active)) {
      expect(['flee', 'shelter']).toContain(p.reaction?.response);
      expect(personBubble(p)).not.toBeNull();
      const did = REACTIONS.responses[p.reaction!.response]!.did;
      expect(p.history.at(-1)?.text).toBe(reactionLine(r, did));
    }
    const w = world();
    const far = reachOf(r, ev('supervolcano', { tile: c.tile + COLS / 2 }), w);
    expect(reachesCrowd(r, far, c, COLS)).toBe(true);
    const r2 = { ...r, reachTiles: 3 };
    expect(reachesCrowd(r2, far, c, COLS)).toBe(false);
  });

  it('volcán: quien huye va a lo más lejos del centro del pueblo y se acerca', () => {
    const c = crowd();
    for (const p of c.people) p.traits = [];
    const r = { ...reaction('volcano'), do: [{ response: 'flee', chance: 1 }] };
    const { walk } = c.paths;
    const fromCenter = (cell: number) => {
      const [x, y] = c.paths.center(cell);
      return Math.hypot(x - walk.x - walk.w / 2, y - walk.y - walk.h / 2);
    };
    const nature = c.paths.nature.map(fromCenter).sort((a, b) => a - b);
    const median = nature[Math.floor(nature.length / 2)]!;
    applyReaction(ctx(), c, r, 0);
    const fleeing = c.people.slice(0, c.active).filter((p) => p.phase === 'go');
    expect(fleeing.length).toBeGreaterThan(c.active / 2);
    const before = fleeing.map((p) => p.target!.field[p.cell]!);
    for (const p of fleeing) {
      const goal = Number(p.target!.key.slice(2));
      expect(fromCenter(goal)).toBeGreaterThan(median);
    }
    run(c, 0, 10);
    const closer = fleeing.filter((p, k) => p.target!.field[p.cell]! < before[k]!);
    expect(closer.length).toBeGreaterThan(fleeing.length / 2);
  });

  it('meteorito (también del cinturón): corren', () => {
    for (const type of ['meteor_impact', 'belt_impact']) {
      const c = crowd();
      const r = reactionFor(ev(type))!;
      expect(r.id).toBe('meteor');
      applyReaction(ctx(), c, r, 0);
      expect(c.people.some((p) => p.reaction?.response === 'flee')).toBe(true);
    }
  });

  it('frío y calor: con frío se meten en casa, con calor pasan hambre', () => {
    expect(reactionFor(ev('climate_changed', { at: -2 }))!.id).toBe('cold');
    expect(reactionFor(ev('climate_changed', { at: 2 }))!.id).toBe('heat');
    expect(reactionFor(ev('climate_changed', { at: 0 }))).toBeUndefined();
    const c = crowd();
    for (const p of c.people) p.traits = [];
    applyReaction(ctx(), c, reaction('cold'), 0);
    run(c, 0, 15);
    const home = c.people.slice(0, c.active).filter((p) => p.reaction?.response === 'home');
    expect(home.length).toBeGreaterThan(0);
    expect(home.filter((p) => p.inside).length).toBeGreaterThan(home.length / 2);
    const h = crowd();
    for (const p of h.people) p.needs.hunger = 0;
    applyReaction(ctx(), h, reaction('heat'), 0);
    const hungry = h.people.filter((p) => p.reaction?.response === 'hungry');
    expect(hungry.length).toBeGreaterThan(0);
    for (const p of hungry) expect(p.needs.hunger).toBeCloseTo(0.5);
  });

  it('plaga: enferman unas, y la cuarentena solo desde su etapa', () => {
    const r = reactionFor(ev('surface_plague'))!;
    expect(r.id).toBe('plague');
    const old = crowd('metals');
    applyReaction(ctx(), old, r, 0);
    expect(old.people.some((p) => p.reaction?.response === 'quarantine')).toBe(false);
    expect(old.people.some((p) => p.reaction?.response === 'sick')).toBe(true);
    const modern = crowd(rules.life.abilities.quarantine);
    for (const p of modern.people) p.traits = [];
    applyReaction(ctx(), modern, r, 0);
    const quarantined = modern.people.filter((p) => p.reaction?.response === 'quarantine');
    const sick = modern.people.filter((p) => p.reaction?.response === 'sick');
    expect(quarantined.length + sick.length).toBe(modern.active);
  });

  it('guerra: llega a los pueblos de los dos bandos y a nadie más', () => {
    const r = reactionFor(ev('war', { attackerId: 3, defenderId: 5 }))!;
    expect(r.id).toBe('war');
    const w = world();
    const ours = crowd('metals', { civId: 3 });
    const theirs = crowd('metals', { civId: 5 });
    const others = crowd('metals', { civId: 9 });
    const reach = reachOf(r, ev('war', { attackerId: 3, defenderId: 5 }), w);
    expect(reachesCrowd(r, reach, ours, COLS)).toBe(true);
    expect(reachesCrowd(r, reach, theirs, COLS)).toBe(true);
    expect(reachesCrowd(r, reach, others, COLS)).toBe(false);
    for (const p of ours.people) p.traits = ['cruel'];
    applyReaction(ctx(), ours, r, 0);
    expect(ours.people.some((p) => p.reaction?.response === 'fight')).toBe(true);
  });

  it('noche: llega al caer; unos van a rezar y otros a encender la luz de casa, su historia lo dice y no se repite', () => {
    const feed = new ReactionFeed();
    feed.world = world();
    feed.rules = rules;
    const c = crowd();
    for (const p of c.people) p.traits = ['devout'];
    feed.deliver(c, COLS, 0, false);
    expect(c.people.some((p) => p.reaction)).toBe(false);
    feed.deliver(c, COLS, 1, true);
    const did = c.people.filter((p) => p.reaction);
    expect(did.length).toBeGreaterThan(0);
    expect(did.length).toBeLessThan(c.active);
    const night = reaction('night');
    const line = reactionLine(night, REACTIONS.responses.pray!.did);
    const lamp = reactionLine(night, REACTIONS.responses.lamp!.did);
    expect(did.some((p) => p.reaction!.response === 'pray')).toBe(true);
    expect(did.some((p) => p.reaction!.response === 'lamp')).toBe(true);
    for (const p of c.people) {
      // Un dibujo encima es algo que hace de verdad (ir al templo, ir a casa a encender la luz) y
      // su historia lo dice.
      const r = p.reaction?.response;
      if (r) expect(p.reaction!.at).toBe(r === 'pray' ? 'cult' : 'home');
      expect(p.history.map((h) => h.text)).toEqual(r ? [r === 'pray' ? line : lamp] : []);
    }
    // No cada fotograma: sigue siendo de noche.
    for (const p of c.people) p.reaction = null;
    feed.deliver(c, COLS, 2, true);
    expect(c.people.some((p) => p.reaction)).toBe(false);
    // Otra noche: quien vuelve a rezar no repite la línea.
    for (let night = 0; night < 6; night++) {
      feed.deliver(c, COLS, 3 + night * 2, false);
      for (const p of c.people) p.choices++;
      feed.deliver(c, COLS, 4 + night * 2, true);
    }
    for (const p of c.people) {
      expect(p.history.filter((h) => h.text === line).length).toBeLessThanOrEqual(1);
      expect(p.history.filter((h) => h.text === lamp).length).toBeLessThanOrEqual(1);
    }
  });

  it('eclipse: rezan, miran o se recogen, y lo cuentan', () => {
    const r = reactionFor(ev('eclipse_seen'))!;
    expect(r.id).toBe('eclipse');
    const c = crowd();
    for (const p of c.people) p.traits = [];
    applyReaction(ctx(), c, r, 0);
    const did = c.people.filter((p) => p.reaction);
    expect(did.length).toBeGreaterThan(0);
    for (const p of did) expect(['pray', 'watch', 'home']).toContain(p.reaction!.response);
    for (const p of c.people) {
      const want = p.reaction
        ? [reactionLine(r, REACTIONS.responses[p.reaction.response]!.did)]
        : [];
      expect(p.history.map((h) => h.text)).toEqual(want);
    }
  });
});

describe('fogonazo', () => {
  /** El suscriptor con un fogonazo de la estrella del planeta en t = 0. */
  function flare(c: Crowd, data?: ReactionsData) {
    const w = world();
    const feed = new ReactionFeed(data);
    feed.world = w;
    feed.rules = rules;
    feed.deliver(c, COLS, 0, false); // el pueblo ya estaba a la vista
    feed.onEvent({ type: 'flare', year: 0, id: STAR, radiusAU: rules.stars.flare.radiusAU });
    feed.deliver(c, COLS, 0, false);
    const hit = reaction('flare').hit!.seconds;
    return { w, feed, hit };
  }

  it('solo llega a los planetas de su estrella a su radio', () => {
    const w = world();
    w.planets.push({ id: 8, hostId: STAR, distance: 5 } as Planet);
    const r = reaction('flare');
    const reach = reachOf(r, { type: 'flare', year: 0, id: STAR, radiusAU: 0.3 }, w);
    expect(reach.planets).toEqual([PLANET]);
  });

  it('el del pincel Fogonazo llega hasta el planeta donde se suelta, aunque esté lejos', () => {
    const w = world();
    w.planets.push({ id: 8, hostId: STAR, distance: 5 } as Planet);
    const reach = reachOf(reaction('flare'), { type: 'flare', year: 0, id: STAR, radiusAU: 5 }, w);
    expect(reach.planets).toContain(8);
  });

  it('la valiente sigue fuera mientras los demás se refugian, y su historia lo cuenta', () => {
    const c = crowd('metals');
    const brave = c.people[0]!;
    for (const p of c.people) p.traits = [];
    brave.traits = ['brave'];
    putOutside(c, brave);
    const { hit } = flare(c, flareAlways('none'));
    expect(brave.reaction?.response).not.toBe('shelter');
    const rest = c.people.slice(1, c.active);
    expect(rest.every((p) => p.reaction?.response === 'shelter')).toBe(true);
    run(c, 0, hit);
    expect(brave.inside).toBe(false);
    expect(rest.every((p) => p.inside)).toBe(true);
    expect(brave.history.map((h) => h.text)).toContain(reaction('flare').hit!.texts.none);
    // Sobrevivir al aire libre la hace famosa: se guarda y lleva su marca.
    expect(brave.notable).toBe(true);
    expect(personMark(brave)).toBe('notable');
    for (const p of rest)
      expect(p.history.map((h) => h.text)).not.toContain(reaction('flare').hit!.texts.none);
  });

  it('una tribu aún no sabe refugiarse: nadie corre a cubierto', () => {
    expect(stages.indexOf('tribes')).toBeLessThan(
      stages.indexOf(rules.life.abilities.shelterFlare),
    );
    const c = crowd('tribes');
    flare(c);
    expect(c.people.some((p) => p.reaction?.response === 'shelter')).toBe(false);
  });

  it('muerte: deja su marca, el notable guarda cuándo murió y su sitio lo ocupa otra persona que sigue al volver', () => {
    const c = crowd('tribes');
    const p = c.people[0]!;
    putOutside(c, p);
    const { w, hit } = flare(c, flareAlways('die'));
    run(c, 0, hit);
    expect(c.alive(p)).toBe(false);
    const heir = c.people[0]!;
    expect(heir.heir).toBe(1);
    expect(heir.name === p.name && heir.seed === p.seed).toBe(false);
    expect(c.fallen.some((f) => f.name === p.name)).toBe(true);
    const n = w.notables.find((x) => x.name === p.name)!;
    expect(n.died).toBeDefined();
    expect(n.history.at(-1)!.text).toBe(reaction('flare').hit!.texts.die);
    // Al volver a poblarse el pueblo, en ese sitio está la heredera, no la muerta.
    const again = crowd('tribes', { notables: w.notables });
    expect(again.people[0]!.seed).toBe(heir.seed);
    expect(again.people[0]!.heir).toBe(1);
    // La heredera desciende de quien murió (hito 8): eso es lo único de su historia.
    expect(again.people[0]!.history.every((h) => h.text.startsWith('Desciende de'))).toBe(true);
    // La marca se va a su tiempo.
    run(c, hit, hit + REACTIONS.fallenSeconds + 1);
    expect(c.fallen.length).toBe(0);
  });

  it('enfermedad: se va a casa enferma con su dibujo', () => {
    const c = crowd('tribes');
    const p = c.people[0]!;
    putOutside(c, p);
    const { hit } = flare(c, flareAlways('sick'));
    run(c, 0, hit);
    expect(p.reaction?.response).toBe('sick');
    expect(personBubble(p)).toEqual(REACTIONS.bubbles[REACTIONS.sick.bubble]);
    expect(p.history.at(-1)!.text).toBe(reaction('flare').hit!.texts.sick);
  });

  it('rasgo nuevo: mutate_up y mutate_down pasan a rasgos', () => {
    for (const id of ['starlit', 'starscar']) {
      const c = crowd('tribes');
      const p = c.people[0]!;
      putOutside(c, p);
      const { w, hit } = flare(c, flareAlways(`trait:${id}`));
      run(c, 0, hit);
      expect(p.traits).toContain(id);
      expect(w.notables.find((n) => n.name === p.name)?.traits).toContain(id);
      // Sobrevive marcada: el aviso del logro Bajo la estrella (sin plantilla del diario).
      const marked = drainEvents(w).filter((e) => e.type === 'flare_marked');
      expect(marked.some((e) => e.name === p.name && e.trait === id)).toBe(true);
    }
    expect(reaction('flare').hit!.outcomes.mutate_up).toBe('trait:starlit');
    expect(reaction('flare').hit!.outcomes.mutate_down).toBe('trait:starscar');
  });

  it('a quien está dentro no le pasa nada', () => {
    const c = crowd('tribes');
    const { hit } = flare(c, flareAlways('die'));
    const inside = c.people.slice(0, c.active).filter((p) => p.inside);
    run(c, 0, hit - 0.01);
    const stillIn = inside.filter((p) => p.inside);
    run(c, hit - 0.01, hit);
    for (const p of stillIn) if (p.inside) expect(c.alive(p)).toBe(true);
  });

  it('la aurora se ve desde que llega el golpe y se va', () => {
    const c = crowd('metals');
    const { feed, hit } = flare(c);
    const sky = reaction('flare').sky!;
    expect(feed.skyAt(PLANET, hit - 0.1)).toBeNull();
    expect(feed.skyAt(PLANET, hit + sky.fadeIn)!.strength).toBeCloseTo(1);
    expect(feed.skyAt(PLANET, hit + sky.seconds + 0.1)).toBeNull();
    expect(feed.skyAt(PLANET + 1, hit + 2)).toBeNull();
  });

  it('un pueblo que aparece después del fogonazo no lo revive', () => {
    const feed = new ReactionFeed();
    feed.world = world();
    feed.rules = rules;
    feed.onEvent({ type: 'flare', year: 0, id: STAR, radiusAU: 0.3 });
    const c = crowd('metals');
    feed.deliver(c, COLS, 5, false);
    expect(c.people.some((p) => p.reaction)).toBe(false);
  });
});

describe('cabos sueltos de las reacciones', () => {
  const ctx = () => ({ world: world(), rules });
  const goalOf = (p: Person) => Number(p.target!.key.slice(2));

  it('quien huye se va al lado contrario del evento (volcán al oeste: huyen al este)', () => {
    for (const [dx, sign] of [
      [-6, 1],
      [6, -1],
    ] as const) {
      const c = crowd();
      for (const p of c.people) p.traits = [];
      const r = { ...reaction('volcano'), do: [{ response: 'flee', chance: 1 }] };
      const { walk } = c.paths;
      const cx = walk.x + walk.w / 2;
      applyReaction(ctx(), c, r, 0, 0, { from: c.tile + dx, cols: COLS, rows: 20 });
      const fleeing = c.people.slice(0, c.active).filter((p) => p.phase === 'go');
      expect(fleeing.length).toBeGreaterThan(c.active / 2);
      for (const p of fleeing) {
        expect(p.reaction!.dir).toEqual([sign, 0]);
        expect((c.paths.center(goalOf(p))[0] - cx) * sign).toBeGreaterThan(0);
      }
    }
  });

  it('el suscriptor pasa el sitio del evento: la huida mira al lado contrario', () => {
    const feed = new ReactionFeed();
    feed.world = world();
    feed.rules = rules;
    const c = crowd();
    feed.deliver(c, COLS, 0, false);
    feed.onEvent(ev('supervolcano', { tile: c.tile - COLS * 3 }));
    feed.deliver(c, COLS, 1, false, 20);
    const fled = c.people.filter((p) => p.reaction?.response === 'flee');
    expect(fled.length).toBeGreaterThan(0);
    for (const p of fled) expect(p.reaction!.dir).toEqual([0, 1]);
  });

  it('si el calor dura, al amanecer algunos se marchan hacia el polo y lo cuentan', () => {
    const r = REACTIONS.reactions.find((x) => x.scope === 'dawn')!;
    expect(r.id).toBe('heat_long');
    expect(r.toward).toBe('pole');
    // Con unos datos en los que todos se marchan.
    const data: ReactionsData = {
      ...REACTIONS,
      reactions: REACTIONS.reactions.map((x) =>
        x.id === r.id ? { ...x, do: [{ response: 'migrate', chance: 1 }] } : x,
      ),
    };
    const run1 = (level: number, rows: number) => {
      const w = world();
      (w.planets[0] as Planet & { climateLevel: number }).climateLevel = level;
      const feed = new ReactionFeed(data);
      feed.world = w;
      feed.rules = rules;
      const c = crowd();
      for (const p of c.people) p.traits = [];
      feed.deliver(c, COLS, 0, true, rows);
      feed.deliver(c, COLS, 1, false, rows);
      return c;
    };
    // Sin calor, nadie.
    expect(run1(0, 40).people.some((p) => p.reaction)).toBe(false);
    // Pueblo en la fila 10 de 40: el polo cercano es el norte.
    const c = run1(1, 40);
    const gone = c.people.slice(0, c.active).filter((p) => p.reaction?.response === 'migrate');
    expect(gone.length).toBeGreaterThan(0);
    const line = reactionLine(r, REACTIONS.responses.migrate!.did);
    const cy = c.paths.walk.y + c.paths.walk.h / 2;
    for (const p of gone) {
      expect(p.reaction!.dir).toEqual([0, -1]);
      expect(p.history.at(-1)?.text).toBe(line);
      if (p.target) expect(c.paths.center(goalOf(p))[1]).toBeLessThan(cy);
    }
    // Pueblo en la fila 10 de 16: el sur.
    const s = run1(1, 16);
    for (const p of s.people.filter((q) => q.reaction)) expect(p.reaction!.dir).toEqual([0, 1]);
  });

  it('la luz de una casa se enciende cuando hay alguien dentro', () => {
    const c = crowd();
    for (const p of c.people.slice(0, c.active)) {
      if (!p.inside && p.cell >= 0) c.occupied[p.cell] = 0;
      p.inside = true;
      p.cell = -1;
    }
    expect(c.litBuildings().size).toBe(0);
    const p = c.people[0]!;
    p.inside = true;
    p.cell = c.paths.doors[p.home]![0]!;
    expect([...c.litBuildings()]).toEqual([p.home]);
  });
});
