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

/** Qué evento da nombre a qué tipo de cosa, y en qué campo trae el id (por defecto `id`). */
const NAMING: Record<string, { kind: NamedKind; idField?: string }> = {
  star_named: { kind: 'star' },
  planet_named: { kind: 'planet' },
  civ_born: { kind: 'civ' },
  civ_named: { kind: 'civ' },
  // La que se independiza de un imperio también es una civilización nueva.
  civ_seceded: { kind: 'civ', idField: 'civId' },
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
  /** Ids de las civilizaciones apuntadas, para ver de un vistazo si falta alguna. */
  private civIds = new Set<number>();

  /** Apunta o renombra lo que nombra el evento. Devuelve si cambió algo. */
  onEvent(e: SimEvent): boolean {
    const naming = NAMING[e.type];
    if (!naming) return false;
    const id = Number(e[naming.idField ?? 'id']);
    const name = typeof e.name === 'string' ? e.name : '';
    if (!Number.isFinite(id) || !name) return false;
    const found = this.list.find((x) => x.kind === naming.kind && x.id === id);
    if (found) {
      found.name = name;
      return true;
    }
    this.add({ kind: naming.kind, id, name, since: e.year, gone: null });
    return true;
  }

  /**
   * Marca con el año actual lo que ya no existe y apunta las civilizaciones vivas que falten (las
   * de una partida guardada antes de que la secesión entrara en la lista).
   */
  refresh(world: World): void {
    for (const e of this.list) {
      if (e.gone === null && !namedExists(world, e.kind, e.id)) e.gone = world.year;
    }
    for (const civ of world.civs) {
      if (this.civIds.has(civ.id) || !civ.name) continue;
      this.add({ kind: 'civ', id: civ.id, name: civ.name, since: civ.bornYear, gone: null });
    }
  }

  private add(entry: NamedEntry): void {
    this.list.push(entry);
    if (entry.kind === 'civ') this.civIds.add(entry.id);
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
    this.civIds = new Set(this.list.filter((e) => e.kind === 'civ').map((e) => e.id));
  }
}
