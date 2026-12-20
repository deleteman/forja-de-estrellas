// Notables (fase 11, hito 5; anexo 2 §4): la gente a la vista sale de la semilla y no se guarda,
// salvo quien el jugador tocó y cambió. Un notable es su persona (planeta, pueblo y número en la
// multitud) con lo que se le cambió y su historia; al volver a poblarse el pueblo, la persona de
// ese número vuelve con ello. Se guarda en `world.notables` (SAVE_VERSION 17).

import type { LifeSlot } from '../../rules/lifespan';

/** Una línea de la historia de alguien. */
export interface HistoryEntry {
  /** Año del mundo. */
  year: number;
  text: string;
}

export interface Notable {
  planetId: number;
  /** Casilla de su pueblo (la ciudad de la superficie). */
  tile: number;
  /** Su número en la multitud del pueblo (la semilla la da igual). */
  index: number;
  /** Su generación en ese sitio (rules/lifespan.ts): cuando pasa, ha muerto. */
  gen: number;
  /**
   * Cuántas murieron antes de tiempo en ese sitio y generación (fogonazo, hito 6): la que vive
   * ahora es la heredera número `heir` (sin él, 0).
   */
  heir?: number;
  /** Año en que murió antes de tiempo (sin él, vive o murió de vieja). */
  died?: number;
  /**
   * El reloj de la vida de su sitio (rules/lifespan.ts), para saber sin su pueblo a la vista cuándo
   * muere y qué generación vive ahí (hito 8). Las de antes lo reciben al volver a poblarse el pueblo.
   */
  life?: LifeSlot;
  /** Su civilización (la de su pueblo): a ella empujan los rasgos de su linaje. */
  civId?: number;
  /** Su muerte ya está en el diario (sim/people/lineageUpdate.ts). */
  ended?: boolean;
  /** Su linaje ya llegó a `lineage.lastedAt` generaciones y se contó (`lineage_lasted`). */
  lasted?: boolean;
  name: string;
  traits: string[];
  /** Id de su oficio (people.json `jobs`). */
  job: string;
  leader: boolean;
  /** Fue líder y un dios le quitó el mando para dárselo a otra. */
  exLeader: boolean;
  /** Lo que se suma a su ánimo. */
  mood: number;
  inspired: boolean;
  history: HistoryEntry[];
}

/** Lo que se le puede cambiar a una persona (y lo que se guarda de un notable). */
export type NotableFields = Omit<
  Notable,
  'planetId' | 'tile' | 'index' | 'gen' | 'name' | 'heir' | 'died' | 'life' | 'civId' | 'ended' | 'lasted'
>;

export function findNotable(
  list: readonly Notable[],
  planetId: number,
  tile: number,
  index: number,
  gen: number,
  heir = 0,
): Notable | undefined {
  return list.find(
    (n) =>
      n.planetId === planetId &&
      n.tile === tile &&
      n.index === index &&
      n.gen === gen &&
      (n.heir ?? 0) === heir,
  );
}

/** Cuántas murieron antes de tiempo en ese sitio y generación (la que vive es su heredera). */
export function heirOf(
  list: readonly Notable[],
  planetId: number,
  tile: number,
  index: number,
  gen: number,
): number {
  let n = 0;
  for (const o of list) {
    if (o.planetId === planetId && o.tile === tile && o.index === index && o.gen === gen)
      if (o.died !== undefined) n++;
  }
  return n;
}

/** Los notables de un pueblo. */
export function townNotables(list: readonly Notable[], planetId: number, tile: number): Notable[] {
  return list.filter((n) => n.planetId === planetId && n.tile === tile);
}

/** Apunta una línea en una historia sin pasar de `max` (las más viejas se van). */
export function addHistory(list: HistoryEntry[], entry: HistoryEntry, max: number): void {
  list.push(entry);
  if (list.length > max) list.splice(0, list.length - max);
}

/** Una copia que no comparte listas con el original (para deshacer). */
export function copyNotable(n: Notable): Notable {
  return {
    ...n,
    ...(n.life ? { life: { ...n.life } } : {}),
    traits: [...n.traits],
    history: n.history.map((h) => ({ ...h })),
  };
}
