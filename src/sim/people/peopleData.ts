// Los datos de los habitantes (data/people.json): estados, oficios por etapa y sprites. Un estado o
// un oficio nuevo es una entrada en esa tabla; los números del sim, en rules.surface.people.
import peopleJson from '../../../data/people.json';

/**
 * A dónde va una persona: su casa, un uso de edificio, lo de su oficio, la plaza, la hierba, lejos
 * del centro (`away`: huir) o el edificio más cercano (`cover`: refugiarse), estos dos del hito 6.
 */
export type PlaceKind =
  'home' | 'food' | 'work' | 'cult' | 'shelter' | 'job' | 'plaza' | 'nature' | 'away' | 'cover';

export interface StateDef {
  id: string;
  label: string;
  /** La necesidad que lo empuja y que baja `satisfy` por segundo mientras se está en él. */
  need?: string;
  at: PlaceKind;
  seconds: number;
  satisfy?: number;
  /** Suma `nightRest` de noche / `dayWork` de día (rules.surface.people). */
  night?: boolean;
  day?: boolean;
}

export interface JobDef {
  id: string;
  label: string;
  at: PlaceKind;
  weight: number;
}

/**
 * Colores de la imagen que se cambian por los de cada persona. `skin.more`: otros tonos de piel del
 * dibujo (luz, hondos), que guardan con la piel de la persona la relación que tienen con `light`.
 * Sin `hair` (razas sin pelo) no se cambian pelo ni barba.
 */
export interface SpriteSwap {
  skin: { light: string; shadow: string; more?: string[] };
  hair?: { base: string; light: string };
  eyes: string;
  stubble?: string;
}

export interface PeopleData {
  states: StateDef[];
  /** Marca sobre la cabeza de la líder y de los notables ('x' = color; contorno alrededor). */
  marks: Record<
    'leader' | 'notable' | 'lineage',
    { color: string; outline: string; pixels: string[] }
  >;
  /** El nombre de cada necesidad en la ficha. */
  needLabels: Record<string, string>;
  fallback: Partial<Record<PlaceKind, PlaceKind>>;
  jobs: Record<string, JobDef[]>;
  sprites: Record<string, Record<string, string>>;
  /** Carpeta de las pequeñas → carpeta de las de detalle. */
  detailDir: Record<string, string>;
  swap: Record<string, SpriteSwap>;
}

export const PEOPLE = peopleJson as unknown as PeopleData;

const NO_JOB: JobDef = { id: 'none', label: 'sin oficio', at: 'plaza', weight: 1 };

/** Un oficio de la etapa por pesos (`r` en [0, 1)). */
export function pickJob(stage: string, r: number, data: PeopleData = PEOPLE): JobDef {
  const list = data.jobs[stage] ?? [];
  const total = list.reduce((a, j) => a + j.weight, 0);
  let left = r * total;
  for (const j of list) if ((left -= j.weight) < 0) return j;
  return list[list.length - 1] ?? NO_JOB;
}
