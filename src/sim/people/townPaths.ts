// Los caminos de un pueblo para sus habitantes (fase 11, hito 4): la rejilla para andar de su plano
// y los campos de flujo hacia cada destino, calculados al pedirlos y guardados por plano. Qué es cada
// destino (su casa, un uso de edificio, la plaza, la hierba) es una tabla, PLACES: añadir uno es
// una entrada más.
import type { PeopleRules } from '../../rules/config';
import { flowField, walkable, walkGrid, type WalkGrid } from '../../rules/flowField';
import { KIND } from '../../rules/settlementGround';
import type { SettlementPlan } from '../../rules/settlementLayout';
import type { PeopleData, PlaceKind } from './peopleData';

/** A dónde va una persona: el campo que la lleva y si allí entra en un edificio o pasea fuera. */
export interface Target {
  key: string;
  field: Float64Array;
  /** Entra (no se ve) al llegar. */
  inside: boolean;
}

/** Lo que una persona aporta para elegir su destino. */
export interface Seeker {
  home: number;
  jobAt: PlaceKind;
  /** Azar de la elección (0..1), p. ej. qué trozo de hierba. */
  pick: number;
  /** Quien huye, hacia dónde (de largo 1): al lado contrario del evento o al polo. */
  dir?: readonly [number, number];
}

/** Entre cuántos sitios de los más lejanos elige quien huye (para no ir todos al mismo). */
const AWAY_PICKS = 6;

/** Campos guardados por pueblo como mucho (cada uno es una rejilla de números). */
const MAX_FIELDS = 48;

export class TownPaths {
  readonly walk: WalkGrid;
  private readonly fields = new Map<string, Float64Array>();
  /** Puerta (subceldas pisables delante) de cada edificio del plano. */
  readonly doors: number[][];
  readonly nature: number[] = [];
  readonly plaza: number[] = [];
  /** Donde puede estar alguien al empezar: suelo, camino, calle, plaza. */
  readonly stand: number[] = [];

  constructor(
    readonly plan: SettlementPlan,
    costs: PeopleRules['costs'],
  ) {
    const g = plan.ground!;
    this.walk = walkGrid(g, plan.props, costs);
    for (let i = 0; i < g.kind.length; i++) {
      if (!walkable(this.walk, i)) continue;
      const k = g.kind[i]!;
      if (k === KIND.nature) this.nature.push(i);
      else this.stand.push(i);
      if (k === KIND.plaza) this.plaza.push(i);
    }
    if (this.plaza.length === 0) this.plaza.push(...this.aroundFeatures());
    if (this.plaza.length === 0) {
      const c = this.nearestWalkable(plan.sub / 2, plan.sub / 2);
      if (c >= 0) this.plaza.push(c);
    }
    this.doors = plan.buildings.map((b) => this.doorOf(b));
    this.doors.forEach((list, n) => {
      for (const c of list) if (!this.doorOwner.has(c)) this.doorOwner.set(c, n);
    });
  }

  /** De qué edificio es la puerta en la subcelda c (el primero, si la comparten). */
  readonly doorOwner = new Map<number, number>();

  /** Índice de la rejilla de la subcelda (x, y) del plano (-1 si cae fuera). */
  index(x: number, y: number): number {
    const lx = Math.floor(x) - this.walk.x;
    const ly = Math.floor(y) - this.walk.y;
    if (lx < 0 || ly < 0 || lx >= this.walk.w || ly >= this.walk.h) return -1;
    return ly * this.walk.w + lx;
  }

  /** Centro de la subcelda i en subceldas del plano. */
  center(i: number): [number, number] {
    const x = i % this.walk.w;
    return [this.walk.x + x + 0.5, this.walk.y + (i - x) / this.walk.w + 0.5];
  }

  /** El campo de flujo con esa clave (lo calcula la primera vez). */
  field(key: string, sources: () => readonly number[]): Float64Array {
    let f = this.fields.get(key);
    if (f) return f;
    f = flowField(this.walk, sources());
    if (this.fields.size >= MAX_FIELDS) this.fields.delete(this.fields.keys().next().value!);
    this.fields.set(key, f);
    return f;
  }

  /** Las subceldas pisables pegadas al pie de un edificio, las de delante primero. */
  private doorOf(b: { x: number; y: number; w: number; h: number }): number[] {
    const front: number[] = [];
    for (let x = b.x; x < b.x + b.w; x++) {
      const i = this.index(x, b.y + b.h);
      if (walkable(this.walk, i)) front.push(i);
    }
    if (front.length > 0) return front;
    const ring: number[] = [];
    for (let y = b.y - 1; y <= b.y + b.h; y++) {
      for (let x = b.x - 1; x <= b.x + b.w; x++) {
        if (y >= b.y && y < b.y + b.h && x >= b.x && x < b.x + b.w) continue;
        const i = this.index(x, y);
        if (walkable(this.walk, i)) ring.push(i);
      }
    }
    return ring;
  }

  /** Lo pisable junto a la fogata o la plaza. */
  private aroundFeatures(): number[] {
    const out: number[] = [];
    for (const f of this.plan.features) {
      for (let y = f.y - 1; y <= f.y + f.h; y++) {
        for (let x = f.x - 1; x <= f.x + f.w; x++) {
          const i = this.index(x, y);
          if (walkable(this.walk, i)) out.push(i);
        }
      }
    }
    return out;
  }

  private nearestWalkable(x: number, y: number): number {
    let best = -1;
    let bestD = Infinity;
    for (let i = 0; i < this.walk.cost.length; i++) {
      if (!walkable(this.walk, i)) continue;
      const [cx, cy] = this.center(i);
      const d = Math.hypot(cx - x, cy - y);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    return best;
  }
}

/** Cómo se resuelve cada clase de destino (null si en este pueblo no hay). */
type PlaceResolver = (paths: TownPaths, who: Seeker) => Target | null;

const byUse =
  (use: string): PlaceResolver =>
  (paths) => {
    const list = paths.plan.buildings.flatMap((b, n) => (b.def.use === use ? [n] : []));
    const sources = list.flatMap((n) => paths.doors[n]!);
    if (sources.length === 0) return null;
    return { key: `use:${use}`, field: paths.field(`use:${use}`, () => sources), inside: true };
  };

export const PLACES: Record<Exclude<PlaceKind, 'job'>, PlaceResolver> = {
  home(paths, who) {
    const doors = paths.doors[who.home];
    if (!doors || doors.length === 0) return null;
    const key = `b:${who.home}`;
    return { key, field: paths.field(key, () => doors), inside: true };
  },
  food: byUse('food'),
  work: byUse('work'),
  cult: byUse('cult'),
  shelter: byUse('shelter'),
  plaza(paths) {
    if (paths.plaza.length === 0) return null;
    return { key: 'plaza', field: paths.field('plaza', () => paths.plaza), inside: false };
  },
  nature(paths, who) {
    if (paths.nature.length === 0) return null;
    const cell = paths.nature[Math.floor(who.pick * paths.nature.length) % paths.nature.length]!;
    const key = `c:${cell}`;
    return { key, field: paths.field(key, () => [cell]), inside: false };
  },
  // A cubierto: la puerta más cercana de un refugio o, si el pueblo no tiene, de cualquier edificio.
  cover(paths) {
    const shelter = byUse('shelter')(paths, { home: -1, jobAt: 'plaza', pick: 0 });
    if (shelter) return shelter;
    const sources = paths.doors.flat();
    if (sources.length === 0) return null;
    return { key: 'cover', field: paths.field('cover', () => sources), inside: true };
  },
  // Huir: la hierba (o, sin ella, el suelo) más lejos del centro del pueblo, una de las más lejanas;
  // con `dir`, la que más se adentra hacia ese lado (lejos de lo que pasa, o hacia el fresco).
  away(paths, who) {
    const list = paths.nature.length > 0 ? paths.nature : paths.stand;
    if (list.length === 0) return null;
    const { walk } = paths;
    const cx = walk.x + walk.w / 2;
    const cy = walk.y + walk.h / 2;
    const far = list
      .map((i) => {
        const [x, y] = paths.center(i);
        const d = who.dir
          ? (x - cx) * who.dir[0] + (y - cy) * who.dir[1]
          : Math.hypot(x - cx, y - cy);
        return { i, d };
      })
      .sort((a, b) => b.d - a.d || a.i - b.i)
      .slice(0, AWAY_PICKS);
    const cell = far[Math.floor(who.pick * far.length) % far.length]!.i;
    const key = `c:${cell}`;
    return { key, field: paths.field(key, () => [cell]), inside: false };
  },
};

/**
 * El destino de una clase para alguien: la suya o, si en el pueblo no hay, la de `fallback` de
 * data/people.json (la casa al final). `job` es lo de su oficio.
 */
export function resolvePlace(
  paths: TownPaths,
  kind: PlaceKind,
  who: Seeker,
  data: PeopleData,
): Target | null {
  const seen = new Set<PlaceKind>();
  let k: PlaceKind | undefined = kind;
  while (k && !seen.has(k)) {
    seen.add(k);
    const real: PlaceKind = k === 'job' ? who.jobAt : k;
    if (real !== 'job') {
      const t = PLACES[real](paths, who);
      if (t) return t;
    }
    k = data.fallback[real] ?? data.fallback[k];
  }
  return kind === 'home' ? null : PLACES.home(paths, who);
}
