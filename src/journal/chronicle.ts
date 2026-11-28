// El diario del dios (sección 7 del GDD): la crónica de la partida. Escucha el bus de eventos
// (observador: la simulación no sabe que existe) y se queda con los que tienen plantilla en
// data/journal.json, del diseñador. Los textos se rellenan al enseñarlos, así que cambiar una
// plantilla cambia también las entradas viejas.
import journalJson from '../../data/journal.json';
import { matchesEvent } from '../achievements/conditions';
import type { SimEvent } from '../sim/events';

export interface JournalCategory {
  id: string;
  label: string;
}

/** Plantilla de un tipo de evento: `where` filtra como en los logros; `{campo}` se rellena. */
export interface JournalTemplate {
  event: string;
  where?: Record<string, unknown>;
  category: string;
  text: string;
  /**
   * Las entradas de un mismo grupo y un mismo planeta (`id`) se juntan en una: la nueva sustituye
   * a la anterior y cuenta cuántas lleva dentro (`grouped`). Así las catástrofes no inundan la lista.
   */
  group?: string;
}

/** ¿Van juntas en el diario? Mismo grupo y mismo planeta. */
function sameGroup(group: string, a: SimEvent, b: SimEvent): boolean {
  return templateFor(a)?.group === group && typeof a.id === 'number' && a.id === b.id;
}

export const JOURNAL = journalJson as {
  categories: JournalCategory[];
  entries: JournalTemplate[];
};

/** La plantilla que corresponde a un evento (la primera que encaja), si tiene. */
export function templateFor(e: SimEvent): JournalTemplate | undefined {
  return JOURNAL.entries.find((t) => matchesEvent(t, e));
}

/** Entradas que se guardan como mucho (las más viejas se van). */
export const CHRONICLE_LIMIT = 500;

export class Chronicle {
  private list: SimEvent[] = [];

  /** Apunta el evento si tiene plantilla. Devuelve si lo ha apuntado. */
  add(e: SimEvent): boolean {
    const t = templateFor(e);
    if (!t) return false;
    this.list.push(t.group ? this.absorb(t.group, e) : e);
    if (this.list.length > CHRONICLE_LIMIT) this.list.splice(0, this.list.length - CHRONICLE_LIMIT);
    return true;
  }

  /**
   * Quita la entrada anterior del mismo grupo y planeta y devuelve la nueva contando las que lleva
   * dentro (una copia: el evento del bus es de todos los que escuchan).
   */
  private absorb(group: string, e: SimEvent): SimEvent {
    const i = this.list.findLastIndex((old) => sameGroup(group, old, e));
    if (i < 0) return e;
    const [old] = this.list.splice(i, 1);
    const before = Number(old!.grouped ?? 0) + 1;
    return { ...e, grouped: before + Number(e.grouped ?? 0) };
  }

  /** De la más nueva a la más vieja, opcionalmente de una categoría. */
  entries(category: string | null = null): SimEvent[] {
    const out = category
      ? this.list.filter((e) => templateFor(e)?.category === category)
      : [...this.list];
    return out.reverse();
  }

  get size(): number {
    return this.list.length;
  }

  toState(): SimEvent[] {
    return [...this.list];
  }

  /** Recupera lo guardado (o, en partidas viejas, lo que quede en el diario de la simulación). */
  restore(events: readonly SimEvent[]): void {
    this.list = [];
    for (const e of events) this.add(e);
  }
}
