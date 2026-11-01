// Índice de nombrados: todo lo que tiene nombre (estrellas y restos que nombró el jugador,
// planetas nombrados y civilizaciones). Escucha el bus como el diario (observador) y apunta el
// año en que cada cosa deja de existir. Se guarda con la partida. No dibuja nada.
import type { SimEvent } from '../sim/events';
import { findCiv } from '../sim/civ';
import { findPlanet } from '../sim/planets';
import { findBody, type World } from '../sim/state';

export type NamedKind = 'star' | 'planet' | 'civ';

/** Orden de los grupos en la lista. */
export const NAMED_KINDS: readonly NamedKind[] = ['star', 'planet', 'civ'];

export interface NamedEntry {
  kind: NamedKind;
  id: number;
  name: string;
  /** Año en que recibió nombre (o nació, una civilización). */
  since: number;
  /** Año en que dejó de existir (null: sigue ahí). */
  gone: number | null;
}

/** Qué evento da nombre a qué tipo de cosa. */
const NAMING: Record<string, NamedKind> = {
  star_named: 'star',
  planet_named: 'planet',
  civ_born: 'civ',
  civ_named: 'civ',
};

/** ¿Sigue existiendo? Un planeta errante también cuenta. */
export function namedExists(world: World, kind: NamedKind, id: number): boolean {
  switch (kind) {
    case 'star':
      return findBody(world, id) !== undefined;
    case 'planet':
      return findPlanet(world, id) !== undefined || world.rogues.some((r) => r.planet.id === id);
    case 'civ':
      return findCiv(world, id) !== undefined;
  }
}

export class NamedIndex {
  private list: NamedEntry[] = [];

  /** Apunta o renombra lo que nombra el evento. Devuelve si cambió algo. */
  onEvent(e: SimEvent): boolean {
    const kind = NAMING[e.type];
    const id = Number(e.id);
    const name = typeof e.name === 'string' ? e.name : '';
    if (!kind || !Number.isFinite(id) || !name) return false;
    const found = this.list.find((x) => x.kind === kind && x.id === id);
    if (found) {
      found.name = name;
      return true;
    }
    this.list.push({ kind, id, name, since: e.year, gone: null });
    return true;
  }

  /** Marca con el año actual lo que ya no existe. */
  refresh(world: World): void {
    for (const e of this.list) {
      if (e.gone === null && !namedExists(world, e.kind, e.id)) e.gone = world.year;
    }
  }

  /** Por grupos (estrellas, planetas, civilizaciones); dentro, lo vivo primero y por nombre. */
  entries(kind: NamedKind | null = null): NamedEntry[] {
    return this.list
      .filter((e) => kind === null || e.kind === kind)
      .sort(
        (a, b) =>
          NAMED_KINDS.indexOf(a.kind) - NAMED_KINDS.indexOf(b.kind) ||
          Number(a.gone !== null) - Number(b.gone !== null) ||
          a.name.localeCompare(b.name, 'es'),
      );
  }

  get size(): number {
    return this.list.length;
  }

  toState(): NamedEntry[] {
    return this.list.map((e) => ({ ...e }));
  }

  restore(entries: readonly NamedEntry[] | undefined): void {
    this.list = (entries ?? []).map((e) => ({ ...e }));
  }
}
