// Habitantes de los pueblos (fase 11, hito 4): misma semilla, misma gente; el campo de flujo lleva
// a casa por los caminos; dos personas no se pisan; el tope se respeta; la máquina de estados
// elige por necesidades; y el sim de muchas cabe en el tiempo de un fotograma.
import { describe, expect, it } from 'vitest';
import { rules } from '../src/rules/config';
import { downhill } from '../src/rules/flowField';
import { hopCycle } from '../src/rules/hop';
import { KIND } from '../src/rules/settlementGround';
import { settlementLayout, type SettlementInput } from '../src/rules/settlementLayout';
import { Crowd, peopleQuotas, townWants, type CrowdInput } from '../src/sim/people/crowd';
import { PEOPLE, pickJob } from '../src/sim/people/peopleData';
import { resolvePlace } from '../src/sim/people/townPaths';
import { RACES, raceOf } from '../src/rules/races';

const stages = rules.life.stages.map((st) => st.id);
const civStages = stages.slice(stages.indexOf(rules.life.civFrom));
const COLS = 40;
const people = rules.surface.people;
const hop = rules.surface.hop;

function plan(stage: string, r = 2, race = 'human') {
  const center = 10 * COLS + 20;
  const tiles: number[] = [];
  for (let dj = -r; dj <= r; dj++)
    for (let di = -r; di <= r; di++) tiles.push(center + dj * COLS + di);
  const input: SettlementInput = {
    tile: center,
    tiles,
    cols: COLS,
    rows: 20,
    isLand: () => true,
    stage,
    stageIds: stages,
    rel: civStages.indexOf(stage),
    race,
    seed: 1234,
    planetId: 7,
  };
  return settlementLayout(input, rules.surface.settlement);
}

function crowd(stage = 'metals', over: Partial<CrowdInput> = {}): Crowd {
  return new Crowd({
    plan: plan(stage),
    seed: 1234,
    planetId: 7,
    race: 'human',
    stage,
    people,
    hop,
    ...over,
  });
}

/** Corre el sim `seconds` segundos desde t0, a pasos de 1 / tickHz. */
function run(c: Crowd, seconds: number, night = false, t0 = 0, check?: () => void): number {
  const dt = 1 / people.tickHz;
  let t = t0;
  for (let n = 0; n < seconds * people.tickHz; n++) {
    t += dt;
    c.step(t, dt, night);
    check?.();
  }
  return t;
}

function noOverlap(c: Crowd): void {
  const seen = new Map<number, number>();
  for (let i = 0; i < c.active; i++) {
    const p = c.people[i]!;
    if (p.inside) continue;
    expect(seen.has(p.cell), `${p.name} y ${seen.get(p.cell)} en la misma subcelda`).toBe(false);
    seen.set(p.cell, i);
    // Nadie pisa un edificio, un objeto ni el agua.
    expect(Number.isFinite(c.paths.walk.cost[p.cell]!)).toBe(true);
  }
}

describe('habitantes', () => {
  it('misma semilla, misma gente (nombre, oficio, casa, colores, sitio); otra semilla, otra', () => {
    const a = crowd();
    const b = crowd();
    a.setActive(10);
    b.setActive(10);
    const view = (c: Crowd) =>
      c.people.map((p) => [p.name, p.job.id, p.home, p.skin, p.hair, p.cell, p.needs]);
    expect(view(b)).toEqual(view(a));
    run(a, 20);
    run(b, 20);
    expect(view(b)).toEqual(view(a));
    const c = crowd('metals', { seed: 99 });
    c.setActive(10);
    expect(view(c)).not.toEqual(view(a));
  });

  it('cada persona mide lo de su raza en races.json (un gris, menos que un alto blanco)', () => {
    const tall = (race: string) => {
      const c = crowd('metals', { plan: plan('metals', 2, race), race });
      c.setActive(20);
      return c.people.map((p) => p.height);
    };
    for (const r of RACES.races) {
      const hs = tall(r.id);
      expect(hs.length).toBeGreaterThan(0);
      const [lo, hi] = raceOf(r.id).look.height;
      for (const h of hs) {
        expect(h).toBeGreaterThanOrEqual(lo);
        expect(h).toBeLessThanOrEqual(hi);
      }
      expect(tall(r.id)).toEqual(hs);
    }
    expect(Math.max(...tall('grey'))).toBeLessThan(Math.min(...tall('tall_white')));
  });

  it('cuánta gente quiere un pueblo: perHouse por casa', () => {
    const p = plan('metals');
    const houses = p.buildings.filter((b) => b.def.use === 'house').length;
    expect(houses).toBeGreaterThan(0);
    expect(townWants(p, people)).toBe(Math.round(houses * people.perHouse));
  });

  it('el tope se reparte desde el centro y nunca se pasa', () => {
    const towns = [
      { want: 50, distance: 9 },
      { want: 80, distance: 1 },
      { want: 30, distance: 4 },
    ];
    const q = peopleQuotas(towns, people.maxAgents);
    expect(q.reduce((a, b) => a + b, 0)).toBeLessThanOrEqual(people.maxAgents);
    expect(q[1]).toBe(Math.min(80, people.maxAgents));
    expect(peopleQuotas(towns, 10)).toEqual([0, 10, 0]);
    // Con menos tope, las que sobran esperan en casa y no ocupan sitio.
    const c = crowd();
    c.setActive(30);
    run(c, 5);
    c.setActive(5);
    for (let i = 5; i < c.people.length; i++) expect(c.people[i]!.inside).toBe(true);
    const taken = [...c.occupied].filter((v) => v > 0);
    expect(taken.every((v) => v <= 5)).toBe(true);
  });

  it('dos personas nunca se pisan, ni en el suelo ni al caer de un salto', () => {
    const c = crowd('industrial');
    c.setActive(c.paths.stand.length > 60 ? 60 : c.paths.stand.length);
    noOverlap(c);
    run(c, 60, false, 0, () => noOverlap(c));
    run(c, 30, true, 60, () => noOverlap(c));
  });

  it('el campo de flujo lleva a casa por los caminos y la gente llega', () => {
    const c = crowd('metals');
    const g = c.paths.plan.ground!;
    const p0 = c.paths.plan;
    const home = p0.buildings.findIndex((b) => b.def.use === 'house');
    const target = resolvePlace(c.paths, 'home', { home, jobAt: 'plaza', pick: 0 }, PEOPLE)!;
    expect(target.inside).toBe(true);
    // Desde lo más lejano a la que se llega, cuesta abajo siempre se llega a la puerta.
    let far = -1;
    for (let i = 0; i < target.field.length; i++) {
      if (Number.isFinite(target.field[i]!) && (far < 0 || target.field[i]! > target.field[far]!))
        far = i;
    }
    let at = far;
    const steps: number[] = [];
    for (let n = 0; n < 2000 && target.field[at] !== 0; n++) {
      at = downhill(c.paths.walk, target.field, at)[0]!;
      steps.push(at);
    }
    expect(target.field[at]).toBe(0);
    expect(c.paths.doors[home]).toContain(at);
    // Más de la mitad del camino va por suelo pisado, caminos o plaza (no por la hierba).
    const paved = steps.filter((i) => g.kind[i] !== KIND.nature).length;
    expect(paved / steps.length).toBeGreaterThan(0.5);
  });

  it('de noche se van a dormir a casa (dentro, sin verse)', () => {
    const c = crowd('metals');
    c.setActive(16);
    run(c, 40, true);
    const asleep = c.people.slice(0, 16).filter((p) => p.state?.id === 'sleep' && p.inside);
    expect(asleep.length).toBeGreaterThan(8);
  });

  it('con hambre eligen comer; sin edificio de comida, comen en casa', () => {
    const c = crowd('metals');
    c.setActive(1);
    const p = c.people[0]!;
    for (const k in p.needs) p.needs[k] = 0;
    p.needs.hunger = 1;
    p.state = null;
    c.step(0.2, 0.2, false);
    expect(c.people[0]!.state?.id).toBe('eat');
    expect(p.target?.key).toBe(`b:${p.home}`);
  });

  it('cada etapa con pueblos tiene oficios y cada persona salta por la parábola', () => {
    for (const stage of civStages) expect(PEOPLE.jobs[stage]?.length ?? 0).toBeGreaterThan(0);
    expect(pickJob('metals', 0).id).toBe(PEOPLE.jobs.metals![0]!.id);
    const c = crowd('metals');
    c.setActive(10);
    run(c, 10);
    const jumping = c.people.find((p) => p.hop);
    expect(jumping).toBeDefined();
    // Un salto nunca empieza antes de acabar el anterior.
    const starts = new Map<number, number>();
    const t = run(c, 10, false, 10, () => {
      for (const p of c.people) {
        if (!p.hop) continue;
        const prev = starts.get(p.index);
        if (prev !== undefined && prev !== p.hop.start) {
          expect(p.hop.start - prev).toBeGreaterThanOrEqual(hopCycle(hop) - 1e-9);
        }
        starts.set(p.index, p.hop.start);
      }
    });
    expect(t).toBeGreaterThan(19);
  });

  it('rendimiento: el tope entero pasa un segundo de sim en pocos milisegundos', () => {
    const c = crowd('industrial', { plan: plan('industrial', 4) });
    c.setActive(people.maxAgents);
    run(c, 2);
    const t0 = performance.now();
    run(c, 4, false, 2);
    const perSecond = (performance.now() - t0) / 4;
    // Se reparte en los fotogramas de un segundo: muy por debajo de un fotograma entero.
    expect(perSecond).toBeLessThan(30);
  });
});
