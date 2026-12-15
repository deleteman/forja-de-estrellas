// Notables (fase 11, hito 5; anexo 2 §4): la gente a la vista sale de la semilla y no se guarda,
// salvo quien el jugador tocó y cambió. Un notable es su persona (planeta, pueblo y número en la
// multitud) con lo que se le cambió y su historia; al volver a poblarse el pueblo, la persona de
// ese número vuelve con ello. Se guarda en `world.notables` (SAVE_VERSION 17).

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
export type NotableFields = Omit<Notable, 'planetId' | 'tile' | 'index' | 'gen' | 'name'>;

export function findNotable(
  list: readonly Notable[],
  planetId: number,
  tile: number,
  index: number,
  gen: number,
): Notable | undefined {
  return list.find(
    (n) => n.planetId === planetId && n.tile === tile && n.index === index && n.gen === gen,
  );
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
    traits: [...n.traits],
    history: n.history.map((h) => ({ ...h })),
  };
}
