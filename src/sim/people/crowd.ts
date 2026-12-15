// Los habitantes de un pueblo (fase 11, hito 4; anexo 2 §4-5): una muestra viva de su población,
// con semilla y sin guardar nada. Cada persona tiene casa, oficio, colores y necesidades, y una
// máquina de estados explícita: elige un estado de data/people.json por puntuación, va (`go`) a
// saltos por el campo de flujo de su destino y se queda (`stay`) dentro del edificio o paseando
// fuera. Nadie salta a una subcelda ocupada o ya pedida (separación local en la rejilla). El sim va
// a `tickHz` pasos por segundo; el dibujo interpola el salto (rules/hop.ts).
import type { HopRules, PeopleRules } from '../../rules/config';
import { downhill, neighbors } from '../../rules/flowField';
import { hopCycle } from '../../rules/hop';
import { hashSeed, makeName, NAMES, seededRandom } from '../../rules/names';
import { lifeAt, lifeSlot, type LifeSlot } from '../../rules/lifespan';
import { raceHeight, raceOf } from '../../rules/races';
import type { SettlementPlan } from '../../rules/settlementLayout';
import { needRate, rollTraits, stateBias, TRAITS, type TraitsData } from '../../rules/traits';
import { findNotable, type HistoryEntry, type Notable } from './notables';
import { PEOPLE, pickJob, type JobDef, type PeopleData, type StateDef } from './peopleData';
import { resolvePlace, TownPaths, type Target } from './townPaths';

/** Un salto en curso: de qué subcelda a cuál y cuándo empezó (segundos del reloj de la vista). */
export interface Hop {
  from: number;
  to: number;
  start: number;
}

export type Phase = 'go' | 'stay';

export interface Person {
  index: number;
  /** Su generación en el sitio `index` (rules/lifespan.ts): al cambiar, ha muerto y la sustituye otra. */
  gen: number;
  seed: number;
  name: string;
  job: JobDef;
  /** Edificio de su casa en el plano (-1 sin casa). */
  home: number;
  skin: string;
  hair: string;
  eyes: string;
  /** Lo que mide (1 = un humano alto), de la altura de su raza en races.json. */
  height: number;
  /** Años (salen del año del mundo: `setYear`). */
  age: number;
  /** Rasgos de data/traits.json (ids). */
  traits: string[];
  /** Lo que se suma a su ánimo (bendiciones, maldiciones, ser líder...). */
  mood: number;
  inspired: boolean;
  leader: boolean;
  /** Fue líder y perdió el mando. */
  exLeader: boolean;
  /** Su historia (solo los notables tienen algo). */
  history: HistoryEntry[];
  needs: Record<string, number>;
  state: StateDef | null;
  phase: Phase;
  target: Target | null;
  /** Hasta cuándo se queda. */
  until: number;
  /** Su subcelda (dentro de un edificio: la puerta por la que saldrá). */
  cell: number;
  inside: boolean;
  hop: Hop | null;
  /** Mira a la derecha (1) o a la izquierda (-1). */
  facing: 1 | -1;
  /** Elecciones hechas (azar de cada una). */
  choices: number;
  /** Pasos seguidos sin poder avanzar. */
  stuck: number;
}

/** Lo que hace falta para poblar un pueblo. */
export interface CrowdInput {
  plan: SettlementPlan;
  seed: number;
  planetId: number;
  race: string;
  stage: string;
  people: PeopleRules;
  hop: HopRules;
  /** Año del mundo al poblarse (luego, `setYear`): da la generación y la edad de cada uno. */
  year?: number;
  /** Notables guardados (world.notables): la persona de su número vuelve con lo suyo. */
  notables?: readonly Notable[];
  data?: PeopleData;
  traits?: TraitsData;
}

const plansPaths = new WeakMap<SettlementPlan, TownPaths>();

/** Los caminos de un plano (uno por plano). */
export function pathsOf(plan: SettlementPlan, costs: PeopleRules['costs']): TownPaths {
  let p = plansPaths.get(plan);
  if (!p) plansPaths.set(plan, (p = new TownPaths(plan, costs)));
  return p;
}

/** Cuánta gente quiere un pueblo: perHouse por casa (al menos una si tiene suelo). */
export function townWants(plan: SettlementPlan, people: PeopleRules): number {
  if (!plan.ground) return 0;
  const houses = plan.buildings.filter((b) => b.def.use === 'house').length;
  return Math.max(1, Math.round(houses * people.perHouse));
}

/**
 * El tope repartido entre los pueblos a la vista: el más cercano al centro de la pantalla primero,
 * cada uno hasta lo que quiere, sin pasar de `max` entre todos.
 */
export function peopleQuotas(
  towns: ReadonlyArray<{ want: number; distance: number }>,
  max: number,
): number[] {
  const order = towns.map((_, i) => i).sort((a, b) => towns[a]!.distance - towns[b]!.distance);
  const out = towns.map(() => 0);
  let left = Math.max(0, Math.floor(max));
  for (const i of order) {
    const n = Math.min(towns[i]!.want, left);
    out[i] = n;
    left -= n;
  }
  return out;
}

export class Crowd {
  readonly people: Person[] = [];
  readonly paths: TownPaths;
  /** Quién ocupa o ha pedido cada subcelda (índice + 1; 0 libre). */
  readonly occupied: Int32Array;
  /** Cuántas personas se mueven y se ven (las demás esperan en casa). */
  active = 0;
  /** Último paso del sim (segundos del reloj de la vista). */
  private last: number | null = null;
  private readonly data: PeopleData;
  private readonly traitData: TraitsData;
  private readonly houses: number[];
  private year_: number;
  private readonly slots: LifeSlot[] = [];

  constructor(private readonly input: CrowdInput) {
    this.data = input.data ?? PEOPLE;
    this.traitData = input.traits ?? TRAITS;
    this.year_ = input.year ?? 0;
    this.paths = pathsOf(input.plan, input.people.costs);
    this.occupied = new Int32Array(this.paths.walk.cost.length);
    this.houses = input.plan.buildings.flatMap((b, n) => (b.def.use === 'house' ? [n] : []));
  }

  /** Cuánta gente se ve: crea las que falten (siempre las mismas por su número) y guarda las que sobran. */
  setActive(n: number): void {
    while (this.people.length < n) this.people.push(this.spawn(this.people.length));
    for (let i = n; i < this.active; i++) this.sendHome(this.people[i]!);
    for (let i = this.active; i < n; i++) this.wake(this.people[i]!);
    this.active = n;
  }

  get planetId(): number {
    return this.input.planetId;
  }

  /** Casilla del pueblo. */
  get tile(): number {
    return this.input.plan.tile;
  }

  get stage(): string {
    return this.input.stage;
  }

  get race(): string {
    return this.input.race;
  }

  get rules(): PeopleRules {
    return this.input.people;
  }

  /** Los oficios de su etapa (para cambiarlo desde la ficha). */
  get jobs(): readonly JobDef[] {
    return this.data.jobs[this.input.stage] ?? [];
  }

  /** El reloj de la vida del sitio `index` (uno por sitio, con su semilla). */
  private slot(index: number): LifeSlot {
    let s = this.slots[index];
    if (!s) {
      const { seed, planetId, plan, stage, race, people } = this.input;
      const factor = raceOf(race).lifespan ?? 1;
      s = lifeSlot(people, stage, factor, hashSeed(seed, planetId, plan.tile, index, 0x11fe));
      this.slots[index] = s;
    }
    return s;
  }

  /**
   * El año del mundo: sube la edad de cada uno y, a quien le pasó su vida, lo sustituye la
   * generación siguiente de su sitio (otra persona, en el mismo sitio y haciendo lo mismo).
   * Devuelve las que murieron.
   */
  setYear(year: number): Person[] {
    this.year_ = year;
    const dead: Person[] = [];
    this.people.forEach((p, i) => {
      const life = lifeAt(this.slot(i), year, this.input.people.adultAge);
      if (life.gen === p.gen) {
        p.age = Math.floor(life.age);
        return;
      }
      const q = this.spawn(i);
      // La nueva sigue donde estaba la anterior (su sitio en la rejilla es el del número).
      q.cell = p.cell;
      q.inside = p.inside;
      q.hop = p.hop;
      q.phase = p.phase;
      q.state = p.state;
      q.target = p.target;
      q.until = p.until;
      q.facing = p.facing;
      this.people[i] = q;
      dead.push(p);
    });
    return dead;
  }

  /** El año del mundo de la multitud (con los años que aún no han dado un paso). */
  get year(): number {
    return this.year_;
  }

  /** La generación que vive ahora en el sitio `index` (esté o no a la vista). */
  genOf(index: number): number {
    return lifeAt(this.slot(index), this.year_, this.input.people.adultAge).gen;
  }

  /** ¿Sigue viva (no la ha sustituido la generación siguiente)? */
  alive(p: Person): boolean {
    return this.people[p.index] === p;
  }

  /** Avanza el sim hasta `now` a pasos de 1 / tickHz (sin pasar de maxTicksPerFrame de golpe). */
  advance(now: number, night: boolean): void {
    const dt = 1 / this.input.people.tickHz;
    if (this.last === null || now < this.last) this.last = now;
    let n = Math.floor((now - this.last) / dt);
    if (n > this.input.people.maxTicksPerFrame) {
      this.last = now - this.input.people.maxTicksPerFrame * dt;
      n = this.input.people.maxTicksPerFrame;
    }
    for (let k = 0; k < n; k++) {
      this.last += dt;
      this.step(this.last, dt, night);
    }
  }

  /** Un paso del sim en el momento t. */
  step(t: number, dt: number, night: boolean): void {
    for (let i = 0; i < this.active; i++) this.think(this.people[i]!, t, dt, night);
  }

  private spawn(index: number): Person {
    const { plan, seed, planetId, race, stage } = this.input;
    const life = lifeAt(this.slot(index), this.year_, this.input.people.adultAge);
    const gen = life.gen;
    const rnd = seededRandom(hashSeed(seed, planetId, plan.tile, index, gen, 0x9e09));
    const raceDef = raceOf(race);
    const look = raceDef.look;
    const pick = <T>(list: readonly T[], fallback: T): T =>
      list.length > 0 ? list[Math.floor(rnd() * list.length) % list.length]! : fallback;
    const needs: Record<string, number> = {};
    for (const k of Object.keys(this.input.people.needs)) needs[k] = rnd() * 0.6;
    const home = this.houses.length > 0 ? this.houses[index % this.houses.length]! : -1;
    const personSeed = hashSeed(seed, planetId, plan.tile, index, gen, 0x5eed);
    // Rasgos con su propio azar: añadirlos no cambia lo que ya salía (nombre, oficio, colores).
    const own = seededRandom(hashSeed(personSeed, 0x7a17));
    const p: Person = {
      index,
      gen,
      seed: personSeed,
      name: makeName(NAMES.civ, rnd),
      job: pickJob(stage, rnd(), this.data),
      home,
      skin: pick(look.skin, '#d9a47c'),
      hair: pick(look.hairColors, ''),
      eyes: pick(look.eyeColors, '#3a6ab0'),
      height: raceHeight(raceDef, personSeed),
      age: Math.floor(life.age),
      traits: rollTraits(own, this.traitData),
      mood: 0,
      inspired: false,
      leader: false,
      exLeader: false,
      history: [],
      needs,
      state: null,
      phase: 'stay',
      target: null,
      until: 0,
      cell: -1,
      inside: true,
      hop: null,
      facing: rnd() < 0.5 ? 1 : -1,
      choices: 0,
      stuck: 0,
    };
    // Empieza fuera, en un sitio libre del pueblo (si no hay, en casa).
    const stand = this.paths.stand;
    for (let tries = 0; tries < 12 && stand.length > 0; tries++) {
      const c = stand[Math.floor(rnd() * stand.length) % stand.length]!;
      if (this.occupied[c] === 0) {
        p.cell = c;
        p.inside = false;
        break;
      }
    }
    if (p.inside) p.cell = this.paths.doors[home]?.[0] ?? stand[0] ?? -1;
    const kept = findNotable(this.input.notables ?? [], planetId, plan.tile, index, gen);
    if (kept) this.restore(p, kept);
    return p;
  }

  /** Lo guardado de un notable, sobre la persona de su número. */
  private restore(p: Person, n: Notable): void {
    p.traits = [...n.traits];
    p.job = this.jobs.find((j) => j.id === n.job) ?? p.job;
    p.leader = n.leader;
    p.exLeader = n.exLeader;
    p.mood = n.mood;
    p.inspired = n.inspired;
    p.history = n.history.map((h) => ({ ...h }));
  }

  /** Lo que sobra del tope espera en casa (deja libre su sitio). */
  private sendHome(p: Person): void {
    this.release(p);
    p.inside = true;
    p.hop = null;
    p.state = null;
    p.phase = 'stay';
    if (p.home >= 0) p.cell = this.paths.doors[p.home]?.[0] ?? p.cell;
  }

  /** Vuelve a contar: sale de casa en cuanto elija qué hacer. */
  private wake(p: Person): void {
    if (!p.inside && p.cell >= 0) {
      if (this.occupied[p.cell] === 0) this.occupied[p.cell] = p.index + 1;
      else p.inside = true;
    }
  }

  private release(p: Person): void {
    if (p.cell >= 0 && this.occupied[p.cell] === p.index + 1) this.occupied[p.cell] = 0;
  }

  private rand(p: Person, salt: number): number {
    return hashSeed(p.seed, p.choices, salt) / 4294967296;
  }

  private think(p: Person, t: number, dt: number, night: boolean): void {
    const rules = this.input.people;
    for (const k in p.needs) {
      const grow = (rules.needs[k] ?? 0) * needRate(p.traits, k, this.traitData);
      p.needs[k] = Math.min(1, p.needs[k]! + grow * dt);
    }
    if (p.phase === 'stay' && p.state?.need && p.state.satisfy) {
      const k = p.state.need;
      p.needs[k] = Math.max(0, (p.needs[k] ?? 0) - p.state.satisfy * dt);
    }
    if (p.hop) {
      if (t < p.hop.start + hopCycle(this.input.hop)) return;
      p.hop = null;
    }
    // Lo de noche (dormir) no acaba mientras siga siendo de noche.
    const held = p.state?.night === true && night && p.inside;
    if (!p.state || (p.phase === 'stay' && t >= p.until && !held)) this.choose(p, t, night);
    if (p.phase === 'go') this.walk(p, t);
    else if (!p.inside && p.target && this.rand(p, Math.floor(t * 7)) < 0.25) this.wander(p, t);
  }

  /** Elige el estado que más puntúa al que se pueda llegar. */
  private choose(p: Person, t: number, night: boolean): void {
    const rules = this.input.people;
    const done = p.state;
    p.choices++;
    const scored = this.data.states
      .map((s, n) => {
        let v = s.need ? (p.needs[s.need] ?? 0) : 0;
        if (s.night && night) v += rules.nightRest;
        if (s.day && !night) v += rules.dayWork;
        v += stateBias(p.traits, s.id, this.traitData);
        if (p.inspired) v += rules.actions.inspire.states?.[s.id] ?? 0;
        if (s === done) v -= rules.noise;
        v += this.rand(p, 0x5c0 + n) * rules.noise;
        return { s, v };
      })
      .sort((a, b) => b.v - a.v);
    const from = p.cell;
    for (const { s } of scored) {
      const target = resolvePlace(
        this.paths,
        s.at,
        { home: p.home, jobAt: p.job.at, pick: this.rand(p, 0x7a1) },
        this.data,
      );
      if (!target || from < 0 || !Number.isFinite(target.field[from]!)) continue;
      p.state = s;
      p.target = target;
      p.phase = 'go';
      p.stuck = 0;
      if (p.inside && target.field[from] === 0) this.arrive(p, t);
      return;
    }
    // Nada a mano: se queda un rato donde está.
    p.state = scored[0]?.s ?? null;
    p.target = null;
    p.phase = 'stay';
    p.until = t + 1;
  }

  private arrive(p: Person, t: number): void {
    const s = p.state!;
    const [a = 1, b = a] = this.input.people.stay;
    p.phase = 'stay';
    p.until = t + s.seconds * (a + (b - a) * this.rand(p, 0x57a));
    if (p.target?.inside) {
      this.release(p);
      p.inside = true;
    }
  }

  /** Un salto hacia su destino: hasta `stride` subceldas cuesta abajo, sin pisar a nadie. */
  private walk(p: Person, t: number): void {
    const target = p.target!;
    if (p.inside) {
      // Sale por la puerta si está libre.
      if (this.occupied[p.cell] !== 0) return;
      this.occupied[p.cell] = p.index + 1;
      p.inside = false;
    }
    if (target.field[p.cell] === 0) {
      this.arrive(p, t);
      return;
    }
    let to = p.cell;
    for (let s = 0; s < this.input.hop.stride; s++) {
      const next = downhill(this.paths.walk, target.field, to).find(
        (j) => this.occupied[j] === 0 || this.occupied[j] === p.index + 1,
      );
      if (next === undefined) break;
      to = next;
    }
    if (to === p.cell) {
      // Atascado: tras unos pasos se aparta a una vecina libre.
      if (++p.stuck > 6) this.wander(p, t, true);
      return;
    }
    p.stuck = 0;
    this.jump(p, to, t);
  }

  /** Pasea cerca de donde está (por su destino, si es fuera) o se aparta si está atascado. */
  private wander(p: Person, t: number, anywhere = false): void {
    const field = p.target?.field;
    const limit = this.input.people.wander * this.input.people.costs.nature;
    const options = neighbors(this.paths.walk, p.cell)
      .map(([j]) => j)
      .filter(
        (j) => this.occupied[j] === 0 && (anywhere || !field || (field[j] ?? Infinity) <= limit),
      );
    if (options.length === 0) return;
    p.choices++;
    p.stuck = 0;
    this.jump(p, options[Math.floor(this.rand(p, 0xa11) * options.length) % options.length]!, t);
  }

  private jump(p: Person, to: number, t: number): void {
    const [fx] = this.paths.center(p.cell);
    const [tx] = this.paths.center(to);
    if (tx !== fx) p.facing = tx > fx ? 1 : -1;
    this.release(p);
    this.occupied[to] = p.index + 1;
    p.hop = { from: p.cell, to, start: t };
    p.cell = to;
  }
}

const crowds = new WeakMap<SettlementPlan, Crowd>();

/** La gente de un plano (una multitud por plano: un plano nuevo, gente nueva). */
export function crowdOf(input: CrowdInput): Crowd {
  let c = crowds.get(input.plan);
  if (!c) crowds.set(input.plan, (c = new Crowd(input)));
  return c;
}
