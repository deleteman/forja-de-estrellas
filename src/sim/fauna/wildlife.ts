// Los animales de cerca (fase 11, hito 7; anexo 2 §7): una muestra viva de las manadas, bancos,
// bandadas y ballenas que de lejos son puntos, con semilla y sin guardar nada. Cada animal es un
// agente como los habitantes: elige su estado por puntuación (tabla de states.ts) y se mueve a
// saltos (rules/hop.ts) por subceldas del mundo, sin pisar a otro ni salirse de su medio (tierra,
// agua o aire). Un depredador con hambre persigue a su presa, que huye; al atraparla deja una marca
// y la presa vuelve a nacer al rato. Duermen a su hora (`sleeps`, la noche de su columna:
// `setNight`) y se asustan con lo que pasa en el planeta (`scare`, desde sim/fauna/scares.ts). El
// sim va a `fauna.tickHz` pasos por segundo.
import type { FaunaRules, HopRules, SurfaceRules } from '../../rules/config';
import { openWater } from '../../rules/shore';
import {
  faunaStride,
  glides,
  migrationShift,
  sleepsNow,
  type GroupKind,
  type Medium,
  type ScareState,
  type SpeciesDef,
} from '../../rules/fauna';
import { hopCycle } from '../../rules/hop';
import { hashSeed } from '../../rules/names';
import { FAUNA_STATES, type FaunaCtx } from './states';

/** Un grupo de animales: su sitio, su especie y los depredadores que lo rondan. */
export interface FaunaGroup {
  /** Único en la escena (tipo y casilla). */
  key: string;
  kind: GroupKind;
  /** Casilla de su sitio (sin migrar). */
  tile: number;
  species: SpeciesDef;
  size: number;
  predator: SpeciesDef | null;
  predators: number;
  /** Casilla donde esperan los depredadores. */
  lair: number;
  /** Domesticados junto a un pueblo. */
  tame: boolean;
}

export interface FaunaHop {
  /** Subceldas de salida. */
  fx: number;
  fy: number;
  start: number;
}

export interface Animal {
  group: FaunaGroup;
  /** Su número en el grupo: primero la manada, luego los depredadores. */
  slot: number;
  /** Cuántas veces ha vuelto a nacer en su número (otra semilla cada vez). */
  gen: number;
  species: SpeciesDef;
  seed: number;
  /** Subceldas del mundo (x da la vuelta; -1 si aún no ha encontrado sitio). */
  x: number;
  y: number;
  hop: FaunaHop | null;
  state: string;
  hunger: number;
  facing: 1 | -1;
  choices: number;
  /** El depredador que se le ha echado encima (ya no salta: la atrapa al caer). */
  pinnedBy: Animal | null;
  /** La presa a la que se ha echado encima (la atrapa al terminar el salto). */
  pounce: Animal | null;
  /** El susto que le llegó (le dura hasta su `until` aunque huya más allá de su alcance). */
  fright: Scare | null;
}

/**
 * Un susto (volcán, meteorito, fogonazo): lo que hacen, hasta cuándo y, si lo trae, de dónde
 * (subceldas del mundo) y a cuántas subceldas llega.
 */
export interface Scare {
  state: ScareState;
  until: number;
  x: number | null;
  y: number | null;
  reach: number | null;
}

/** Donde un depredador atrapó a su presa (se ve un rato). */
export interface CaughtMark {
  x: number;
  y: number;
  until: number;
}

export interface WildInput {
  cols: number;
  rows: number;
  /** Subceldas por casilla (las del plano de los pueblos: el salto mide lo mismo). */
  sub: number;
  seed: number;
  planetId: number;
  fauna: FaunaRules;
  hop: HopRules;
  surface: Pick<SurfaceRules, 'weather'>;
  /** ¿Se puede estar en la casilla k yendo por ese medio? */
  walkable(k: number, on: Medium): boolean;
}

const KIND_SALT: Record<GroupKind, number> = { herd: 1, school: 2, flock: 3, pod: 4 };

export class Wildlife {
  /** Los que se mueven y se ven ahora. */
  readonly animals: Animal[] = [];
  readonly marks: CaughtMark[] = [];
  private readonly slots = new Map<string, Array<Animal | null>>();
  private readonly groups = new Map<string, FaunaGroup>();
  /** Hasta cuándo está vacío un número (su animal murió) y cuántas veces ha nacido. */
  private readonly dead = new Map<string, number>();
  private readonly gens = new Map<string, number>();
  /** Quién ocupa cada subcelda (tierra y agua por un lado, aire por otro). */
  private readonly occupied = new Map<number, Animal>();
  private last: number | null = null;
  private now = 0;
  private scares: Scare[] = [];
  private night: (col: number) => boolean = () => false;
  /** Último número del diario de reacciones que ya han leído (sim/fauna/scares.ts). */
  reactionSeq = -1;
  readonly W: number;
  readonly H: number;
  private readonly ctx: FaunaCtx;

  constructor(private readonly input: WildInput) {
    this.W = input.cols * input.sub;
    this.H = input.rows * input.sub;
    this.ctx = this.makeCtx();
  }

  get rules(): FaunaRules {
    return this.input.fauna;
  }

  /**
   * Los grupos a la vista y cuántos de cada uno se ven (primero la manada, luego los
   * depredadores). Los que ya no están se van y dejan su sitio libre.
   */
  setActive(list: ReadonlyArray<{ group: FaunaGroup; count: number }>): void {
    const keep = new Set<string>();
    for (const { group, count } of list) {
      if (count <= 0) continue;
      keep.add(group.key);
      this.groups.set(group.key, group);
      const slots = this.slots.get(group.key) ?? [];
      this.slots.set(group.key, slots);
      for (let i = count; i < slots.length; i++) if (slots[i]) this.release(slots[i]!);
      slots.length = Math.min(slots.length, count);
      for (let i = 0; i < count; i++) {
        if (slots[i] === undefined) slots[i] = this.born(group, i);
      }
    }
    for (const key of [...this.slots.keys()]) {
      if (keep.has(key)) continue;
      for (const a of this.slots.get(key)!) if (a) this.release(a);
      this.slots.delete(key);
    }
    this.collect();
  }

  /** Dónde es de noche (columna de casilla del mapa). */
  setNight(isNight: (col: number) => boolean): void {
    this.night = isNight;
  }

  /** Un susto nuevo: a quien le llegue, le dura hasta `until`. */
  scare(s: Scare): void {
    this.scares.push(s);
  }

  /** Un susto con su sitio en casillas del mapa (null: llega a todos) y su alcance en casillas. */
  scareTile(state: ScareState, until: number, tile: number | null, reachTiles?: number): void {
    const { cols, sub } = this.input;
    const at =
      tile === null ? null : [((tile % cols) + 0.5) * sub, (Math.floor(tile / cols) + 0.5) * sub];
    this.scare({
      state,
      until,
      x: at ? at[0]! : null,
      y: at ? at[1]! : null,
      reach: at && reachTiles !== undefined ? reachTiles * sub : null,
    });
  }

  get planetId(): number {
    return this.input.planetId;
  }

  /** ¿Es de noche donde está `a`? */
  isNight(a: Animal): boolean {
    return this.night(Math.floor(this.wrapX(a.x) / this.input.sub));
  }

  /**
   * El susto de `a` (null si ninguno): el que le llegó mientras le dure o, si no, el más reciente
   * que le alcanza ahora (y desde entonces es el suyo).
   */
  scareOf(a: Animal): Scare | null {
    if (a.fright && a.fright.until > this.now) return a.fright;
    a.fright = null;
    for (let k = this.scares.length - 1; k >= 0; k--) {
      const s = this.scares[k]!;
      if (s.until <= this.now) continue;
      if (
        s.reach !== null &&
        s.x !== null &&
        s.y !== null &&
        this.dist(a.x, a.y, s.x, s.y) > s.reach
      )
        continue;
      a.fright = s;
      return s;
    }
    return null;
  }

  /** Avanza hasta `now` a pasos de 1 / tickHz (sin pasar de maxTicksPerFrame de golpe). */
  advance(now: number): void {
    const dt = 1 / this.input.fauna.tickHz;
    if (this.last === null || now < this.last) this.last = now;
    let n = Math.floor((now - this.last) / dt);
    if (n > this.input.fauna.maxTicksPerFrame) {
      this.last = now - this.input.fauna.maxTicksPerFrame * dt;
      n = this.input.fauna.maxTicksPerFrame;
    }
    for (let k = 0; k < n; k++) {
      this.last += dt;
      this.step(this.last, dt);
    }
  }

  /** Un paso del sim en el momento t. */
  step(t: number, dt: number): void {
    this.now = t;
    for (let k = this.marks.length - 1; k >= 0; k--)
      if (this.marks[k]!.until <= t) this.marks.splice(k, 1);
    if (this.scares.length > 0) this.scares = this.scares.filter((s) => s.until > t);
    this.reborn();
    for (const a of [...this.animals]) if (this.alive(a)) this.think(a, t, dt);
  }

  /** ¿Sigue vivo (nadie lo ha cazado)? */
  alive(a: Animal): boolean {
    return this.slots.get(a.group.key)?.[a.slot] === a;
  }

  /** El sitio de un animal ahora (subceldas), con la migración de las estaciones. */
  home(a: Animal, t = this.now): [number, number] {
    const { cols, rows, sub } = this.input;
    const g = a.group;
    const base = a.species.prey ? g.lair : g.tile;
    const col = base % cols;
    const row0 = Math.floor(base / cols);
    let row = row0;
    if (g.species.migrates && !g.tame) {
      const shift = migrationShift(t, row0 < rows / 2, this.input.surface, this.input.fauna);
      // Baja lo que pueda sin salirse de su medio.
      for (let s = shift; s !== 0; s -= Math.sign(s)) {
        const r = row0 + s;
        if (r >= 0 && r < rows && this.input.walkable(r * cols + col, a.species.on)) {
          row = r;
          break;
        }
      }
    }
    return [(col + 0.5) * sub, (row + 0.5) * sub];
  }

  /** Distancia en subceldas (da la vuelta a lo ancho). */
  dist(ax: number, ay: number, bx: number, by: number): number {
    let dx = Math.abs(ax - bx) % this.W;
    if (dx > this.W / 2) dx = this.W - dx;
    return Math.hypot(dx, ay - by);
  }

  private collect(): void {
    this.animals.length = 0;
    for (const slots of this.slots.values()) for (const a of slots) if (a) this.animals.push(a);
  }

  private slotKey(g: FaunaGroup, slot: number): string {
    return `${g.key}#${slot}`;
  }

  /** Nace el animal del número `slot` (la generación que toque) en un sitio libre cerca del suyo. */
  private born(g: FaunaGroup, slot: number): Animal | null {
    const k = this.slotKey(g, slot);
    const until = this.dead.get(k);
    if (until !== undefined && until > this.now) return null;
    this.dead.delete(k);
    const gen = this.gens.get(k) ?? 0;
    const species = slot < g.size ? g.species : (g.predator ?? g.species);
    const seed = hashSeed(
      this.input.seed,
      this.input.planetId,
      g.tile,
      KIND_SALT[g.kind],
      slot,
      gen,
    );
    const a: Animal = {
      group: g,
      slot,
      gen,
      species,
      seed,
      x: -1,
      y: -1,
      hop: null,
      state: g.tame ? 'tame' : 'graze',
      hunger: species.prey ? ((seed % 1000) / 1000) * this.input.fauna.huntFrom : 0,
      facing: seed % 2 === 0 ? 1 : -1,
      choices: 0,
      pinnedBy: null,
      pounce: null,
      fright: null,
    };
    this.place(a);
    return a;
  }

  /** Busca un sitio libre de su medio cerca de su sitio. */
  private place(a: Animal): void {
    const [hx, hy] = this.home(a);
    const r = Math.max(1, Math.round(this.roamOf(a)));
    for (let tries = 0; tries < 16; tries++) {
      const x = Math.round(hx + (this.rand(a, 0x91 + tries) * 2 - 1) * r);
      const y = Math.round(hy + (this.rand(a, 0x3c1 + tries) * 2 - 1) * r);
      if (!this.free(a, x, y)) continue;
      a.x = this.wrapX(x);
      a.y = y;
      this.occupied.set(this.key(a, a.x, a.y), a);
      return;
    }
  }

  /** Los números vacíos cuyo tiempo ha pasado vuelven a tener animal (otra generación). */
  private reborn(): void {
    let changed = false;
    for (const [key, slots] of this.slots) {
      const g = this.groups.get(key)!;
      slots.forEach((a, i) => {
        if (a) return;
        const b = this.born(g, i);
        if (b) {
          slots[i] = b;
          changed = true;
        }
      });
    }
    if (changed) this.collect();
  }

  private wrapX(x: number): number {
    return ((x % this.W) + this.W) % this.W;
  }

  private key(a: Animal, x: number, y: number): number {
    return (y * this.W + x) * 2 + (a.species.on === 'air' ? 1 : 0);
  }

  /** ¿Puede estar `a` en (x, y)? Dentro del mapa, en su medio y sin nadie. */
  private free(a: Animal, x: number, y: number): boolean {
    if (y < 0 || y >= this.H) return false;
    const wx = this.wrapX(x);
    const { sub, cols } = this.input;
    const k = Math.floor(y / sub) * cols + Math.floor(wx / sub);
    if (!this.input.walkable(k, a.species.on)) return false;
    if (a.species.on === 'water' && !this.offShore(wx, y)) return false;
    const who = this.occupied.get(this.key(a, wx, y));
    return !who || who === a;
  }

  /**
   * ¿Está la subcelda (x, y) en mar abierto, a `fauna.shore` casillas de la tierra? La orilla
   * dibujada entra en el borde de las casillas de mar: ahí un pez parece que nada sobre la costa.
   */
  private offShore(x: number, y: number): boolean {
    const { sub, cols, rows, fauna } = this.input;
    const isSea = (k: number) => this.input.walkable(k, 'water');
    return openWater(isSea, cols, rows, (x + 0.5) / sub, (y + 0.5) / sub, fauna.shore);
  }

  private release(a: Animal): void {
    if (a.x < 0) return;
    const k = this.key(a, a.x, a.y);
    if (this.occupied.get(k) === a) this.occupied.delete(k);
  }

  private rand(a: Animal, salt: number): number {
    return hashSeed(a.seed, a.choices, salt) / 4294967296;
  }

  private roamOf(a: Animal): number {
    const f = this.input.fauna;
    return (a.group.tame ? f.tameRoam : f.roam) * this.input.sub;
  }

  private think(a: Animal, t: number, dt: number): void {
    if (a.species.prey) a.hunger = Math.min(1, a.hunger + this.input.fauna.hunger * dt);
    // Con un depredador encima no se mueve (si el depredador ya no está, se suelta).
    if (a.pinnedBy) {
      if (this.alive(a.pinnedBy) && a.pinnedBy.pounce === a) return;
      a.pinnedBy = null;
    }
    if (a.hop) {
      // Quien se echó sobre su presa la atrapa al caer, sin esperar a la pausa.
      const hop = this.input.hop;
      if (a.pounce && t >= a.hop.start + hop.crouch + hop.air) {
        const p = a.pounce;
        a.pounce = null;
        if (this.alive(p)) {
          this.catch(a, p, t);
          return;
        }
      }
      if (t < a.hop.start + hopCycle(hop)) return;
      a.hop = null;
    }
    if (a.x < 0) {
      this.place(a);
      return;
    }
    let best = FAUNA_STATES[FAUNA_STATES.length - 1]!;
    let top = -Infinity;
    for (const s of FAUNA_STATES) {
      const v = s.score(a, this.ctx);
      if (v > top) {
        top = v;
        best = s;
      }
    }
    a.state = best.id;
    best.act(a, this.ctx, t);
  }

  /**
   * Un salto de hasta `stride` subceldas, cada una la vecina que mejor puntúa `value` (más alto,
   * mejor) entre las libres de su medio. Si ninguna mejora lo de ahora, no salta.
   */
  private leap(a: Animal, t: number, value: (x: number, y: number) => number): void {
    let x = a.x;
    let y = a.y;
    for (let s = 0; s < faunaStride(a.species, this.input.hop); s++) {
      let bx = x;
      let by = y;
      let bv = value(x, y);
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue;
          const nx = this.wrapX(x + dx);
          const ny = y + dy;
          if (!this.free(a, nx, ny)) continue;
          const v = value(nx, ny);
          if (v > bv) {
            bv = v;
            bx = nx;
            by = ny;
          }
        }
      }
      if (bx === x && by === y) break;
      x = bx;
      y = by;
    }
    if (x !== a.x || y !== a.y) this.jump(a, x, y, t);
  }

  private jump(a: Animal, x: number, y: number, t: number): void {
    let dx = x - a.x;
    if (dx > this.W / 2) dx -= this.W;
    if (dx < -this.W / 2) dx += this.W;
    if (dx !== 0) a.facing = dx > 0 ? 1 : -1;
    this.release(a);
    a.hop = { fx: a.x, fy: a.y, start: t };
    a.x = x;
    a.y = y;
    this.occupied.set(this.key(a, x, y), a);
  }

  /** Lo más cercano del grupo de `a` que cumple `test`, a menos de `reach` subceldas. */
  private nearest(a: Animal, reach: number, test: (b: Animal) => boolean): Animal | null {
    let best: Animal | null = null;
    let bd = reach;
    for (const b of this.slots.get(a.group.key) ?? []) {
      if (!b || b === a || b.x < 0 || !test(b)) continue;
      const d = this.dist(a.x, a.y, b.x, b.y);
      if (d <= bd) {
        bd = d;
        best = b;
      }
    }
    return best;
  }

  private makeCtx(): FaunaCtx {
    const f = () => this.input.fauna;
    const sub = this.input.sub;
    return {
      threat: (a) =>
        a.x < 0
          ? null
          : this.nearest(a, f().fear * sub, (b) => !!b.species.prey?.includes(a.species.id)),
      prey: (a) =>
        a.x < 0 || !a.species.prey
          ? null
          : this.nearest(a, f().sight * sub, (b) => a.species.prey!.includes(b.species.id)),
      homeDistance: (a) => {
        const [hx, hy] = this.home(a);
        return this.dist(a.x, a.y, hx, hy);
      },
      roamOf: (a) => this.roamOf(a),
      hungry: (a) => a.hunger >= f().huntFrom,
      sleepy: (a) => {
        if (a.x < 0 || !sleepsNow(a.species, this.isNight(a))) return false;
        if (a.species.on !== 'air') return true;
        // Un ave se posa a dormir solo sobre tierra.
        const k = Math.floor(a.y / sub) * this.input.cols + Math.floor(this.wrapX(a.x) / sub);
        return this.input.walkable(k, 'land');
      },
      scare: (a) => {
        if (a.x < 0) return null;
        const s = this.scareOf(a);
        if (!s) return null;
        const [hx, hy] = this.home(a);
        return { state: s.state, x: s.x ?? hx, y: s.y ?? hy };
      },
      sleepScore: f().sleepScore,
      scareScore: f().scareScore,
      catchReach: f().catch,
      distance: (a, b) => this.dist(a.x, a.y, b.x, b.y),
      away: (a, from, t) => this.leap(a, t, (x, y) => this.dist(x, y, from.x, from.y)),
      awayFrom: (a, x, y, t) => this.leap(a, t, (nx, ny) => this.dist(nx, ny, x, y)),
      toward: (a, x, y, t) => this.leap(a, t, (nx, ny) => -this.dist(nx, ny, x, y)),
      toHome: (a, t) => {
        const [hx, hy] = this.home(a, t);
        this.leap(a, t, (nx, ny) => -this.dist(nx, ny, hx, hy));
      },
      graze: (a, t) => {
        // Lo que nada o vuela casi no para; lo de tierra da un saltito de vez en cuando.
        const move = glides(a.species) ? f().glideMove : f().grazeHop;
        if (this.rand(a, Math.floor(t * 7)) >= move) return;
        a.choices++;
        // Un saltito a una vecina al azar que no le aleje de más de su sitio.
        const [hx, hy] = this.home(a, t);
        const limit = this.roamOf(a);
        const pick = this.rand(a, 0xa11);
        const order = Math.floor(pick * 8);
        this.leap(a, t, (nx, ny) => {
          if (nx === a.x && ny === a.y) return 0;
          if (
            this.dist(nx, ny, hx, hy) > limit &&
            this.dist(nx, ny, hx, hy) >= this.dist(a.x, a.y, hx, hy)
          )
            return -1;
          // Una dirección favorita por elección (cada vez otra), sin preferir la casilla de origen.
          const dir = Math.round(Math.atan2(ny - a.y, nx - a.x) / (Math.PI / 4)) + 8;
          return 1 + ((dir + order) % 8) / 8;
        });
      },
      catch: (a, prey, t) => this.catch(a, prey, t),
      pounce: (a, prey) => {
        a.pounce = prey;
        prey.pinnedBy = a;
      },
    };
  }

  /** El depredador atrapa a su presa: se le pasa el hambre y la presa deja su marca y su número vacío. */
  private catch(a: Animal, prey: Animal, t: number): void {
    const slots = this.slots.get(prey.group.key);
    if (!slots || slots[prey.slot] !== prey) return;
    this.release(prey);
    slots[prey.slot] = null;
    const k = this.slotKey(prey.group, prey.slot);
    this.dead.set(k, t + this.input.fauna.respawnSeconds);
    this.gens.set(k, prey.gen + 1);
    this.marks.push({ x: prey.x, y: prey.y, until: t + this.input.fauna.markSeconds });
    a.hunger = 0;
    a.choices++;
    this.collect();
  }
}
