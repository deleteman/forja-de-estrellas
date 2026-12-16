// Los estados de los animales (fase 11, hito 7; anexo 2 §7) como tabla: cada uno puntúa lo que le
// conviene a un animal ahora y, si gana, actúa (un salto o nada). La máquina (wildlife.ts) elige el
// que más puntúa en cada paso; un estado nuevo es una entrada más aquí y su nombre en data/fauna.json.
import type { ScareState } from '../../rules/fauna';
import type { Animal } from './wildlife';

/** Lo que un estado puede preguntar y hacer (lo da Wildlife). */
export interface FaunaCtx {
  /** El depredador más cercano a menos de `fear` casillas, si lo hay. */
  threat(a: Animal): Animal | null;
  /** La presa más cercana a menos de `sight` casillas (solo para depredadores con hambre). */
  prey(a: Animal): Animal | null;
  /** Subceldas hasta su sitio (el de la manada, movido por la migración). */
  homeDistance(a: Animal): number;
  /** Subceldas que se aleja de su sitio pastando (`roam` o `tameRoam`). */
  roamOf(a: Animal): number;
  hungry(a: Animal): boolean;
  /** ¿Es su hora de dormir y tiene dónde (las aves, sobre tierra)? */
  sleepy(a: Animal): boolean;
  /**
   * El susto que le dura ahora (volcán, meteorito, fogonazo), si alguno le llega, y de dónde huye
   * (el sitio del evento o, si no lo trae, su propio sitio: se dispersa).
   */
  scare(a: Animal): { state: ScareState; x: number; y: number } | null;
  sleepScore: number;
  scareScore: number;
  /** Subceldas a las que un depredador atrapa a su presa. */
  catchReach: number;
  distance(a: Animal, b: Animal): number;
  away(a: Animal, from: Animal, t: number): void;
  /** Salta a donde más se aleja del punto (x, y) en subceldas. */
  awayFrom(a: Animal, x: number, y: number, t: number): void;
  toward(a: Animal, x: number, y: number, t: number): void;
  toHome(a: Animal, t: number): void;
  graze(a: Animal, t: number): void;
  catch(a: Animal, prey: Animal, t: number): void;
  /** Se echa encima: la presa ya no salta y la atrapa al terminar el salto. */
  pounce(a: Animal, prey: Animal): void;
}

export interface FaunaState {
  id: string;
  score(a: Animal, c: FaunaCtx): number;
  act(a: Animal, c: FaunaCtx, t: number): void;
}

/** Huir: lo primero, si un depredador está cerca; salta a donde más se aleja. */
const flee: FaunaState = {
  id: 'flee',
  score: (a, c) => (!a.species.prey && c.threat(a) ? 10 : 0),
  act(a, c, t) {
    const from = c.threat(a);
    if (from) c.away(a, from, t);
  },
};

const scared = (a: Animal, c: FaunaCtx, state: ScareState): boolean => c.scare(a)?.state === state;

/**
 * Huir asustado (volcán, meteorito): lejos del sitio del evento o, si no lo trae, de su sitio.
 * Antes que nada, también antes que el depredador.
 */
const panic: FaunaState = {
  id: 'panic',
  score: (a, c) => (scared(a, c, 'panic') ? c.scareScore : 0),
  act(a, c, t) {
    const s = c.scare(a);
    if (s) c.awayFrom(a, s.x, s.y, t);
  },
};

/** Agazaparse (el fogonazo): quieto donde está mientras le dure el susto. */
const cower: FaunaState = {
  id: 'cower',
  score: (a, c) => (scared(a, c, 'cower') ? c.scareScore : 0),
  act: () => {},
};

/** Dormir: a su hora (de noche o de día) se queda quieto; un depredador cerca lo despierta. */
const sleep: FaunaState = {
  id: 'sleep',
  score: (a, c) => (c.sleepy(a) ? c.sleepScore : 0),
  act: () => {},
};

/**
 * Cazar: con hambre y una presa a la vista, salta hacia ella; si el salto acaba a su lado, se le
 * echa encima y la atrapa al caer.
 */
const hunt: FaunaState = {
  id: 'hunt',
  score: (a, c) => (a.species.prey && c.hungry(a) && c.prey(a) ? 5 + a.hunger : 0),
  act(a, c, t) {
    const p = c.prey(a);
    if (!p) return;
    if (c.distance(a, p) <= c.catchReach) {
      c.catch(a, p, t);
      return;
    }
    c.toward(a, p.x, p.y, t);
    if (c.distance(a, p) <= c.catchReach) c.pounce(a, p);
  },
};

/** Migrar: si su sitio se ha ido lejos (el invierno lo baja hacia el ecuador), va hacia él. */
const migrate: FaunaState = {
  id: 'migrate',
  score: (a, c) => (!a.group.tame && c.homeDistance(a) > c.roamOf(a) * 2 ? 3 : 0),
  act: (a, c, t) => c.toHome(a, t),
};

/** Con su pueblo: los domesticados pastan cerca de él. */
const tame: FaunaState = {
  id: 'tame',
  score: (a) => (a.group.tame ? 1.5 : 0),
  act: (a, c, t) => c.graze(a, t),
};

/** Pastar (o volar, o nadar): da saltitos cerca de su sitio. */
const graze: FaunaState = {
  id: 'graze',
  score: () => 1,
  act: (a, c, t) => c.graze(a, t),
};

export const FAUNA_STATES: readonly FaunaState[] = [
  panic,
  cower,
  flee,
  hunt,
  sleep,
  migrate,
  tame,
  graze,
];

/** Los estados en los que no se mueve (se dibuja aplastado: dormido o agazapado). */
export const RESTING = new Set(['sleep', 'cower']);
