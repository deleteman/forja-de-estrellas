// Animales de cerca (fase 11, hito 7; anexo 2 §7): las especies de data/fauna.json por bioma y
// etapa de la vida del planeta. Puro: qué especie sale en un grupo (con su azar), qué depredador la
// ronda, si se domestica, lo que avanza y salta cada una y hacia dónde migra con las estaciones.
// Una especie nueva es una entrada en la tabla; nada de esto sabe de ninguna en concreto.
import faunaJson from '../../data/fauna.json';
import type { FaunaRules, HopRules, SurfaceRules } from './config';
import { SURFACE, type BiomeDef } from './surface';
import { seasonShiftK } from './weather';

/** Manada (tierra), banco (peces), bandada (aves) o grupo de ballenas. */
export type GroupKind = 'herd' | 'school' | 'flock' | 'pod';

/** Por dónde se mueve: tierra, agua o aire (por encima de todo). */
export type Medium = 'land' | 'water' | 'air';

export interface SpeciesDef {
  id: string;
  label: string;
  group: GroupKind;
  on: Medium;
  biomes: string[];
  /** Etapa de la vida del planeta desde la que sale y en la que ya no (rules.json life.stages). */
  from: string;
  until?: string;
  count: [number, number];
  weight: number;
  /** A quién caza: es depredador. */
  prey?: string[];
  /** Domesticado: solo junto a los pueblos (life.abilities.domesticate). */
  tame?: boolean;
  migrates?: boolean;
  size: number;
  speed: number;
  leap: number;
  /** Cuándo duerme: de noche o de día (los que cazan de noche); sin él, nunca. */
  sleeps?: 'night' | 'day';
  /** Cómo se dice lo que hace si no es lo de `states` (un ave no pasta: vuela). */
  labels?: Record<string, string>;
  colors: Record<string, string>;
  outline: string;
  pixels: string[];
}

export interface FaunaData {
  /** Cómo se dice cada estado en el toque. */
  states: Record<string, string>;
  /** Marca donde un depredador atrapó a su presa ('x' = color; contorno alrededor). */
  caught: { color: string; outline: string; pixels: string[] };
  /** Lo que hacen ante cada reacción de data/reactions.json (por su id) y cuánto les dura. */
  reactions: Record<string, { state: ScareState; seconds: number }>;
  /** Lo que llevan encima dormidos o asustados. */
  marks: Record<'asleep' | 'scared', { color: string; outline: string; pixels: string[] }>;
  species: SpeciesDef[];
}

/** Lo que hace un animal asustado: huir del sitio del evento o agazaparse quieto. */
export type ScareState = 'panic' | 'cower';

/** ¿Duerme ahora? (`night`: si es de noche donde está.) */
export function sleepsNow(s: Pick<SpeciesDef, 'sleeps'>, night: boolean): boolean {
  return s.sleeps === 'night' ? night : s.sleeps === 'day' ? !night : false;
}

export const FAUNA = faunaJson as unknown as FaunaData;

/**
 * Biomas en los que vive algo: los de cualquier planeta con vida (sin `types` de planetas raros) que
 * salen solos, más los que trae la vida (pasto, bosque). Sin volcán ni cráter.
 */
export function livingBiomes(biomes: readonly BiomeDef[] = SURFACE.biomes): BiomeDef[] {
  return biomes.filter((b) => !b.types && (b.natural !== false || b.grows === true));
}

/** ¿Sale esta especie en la etapa `stage` (índice en life.stages)? */
export function inStage(s: SpeciesDef, stage: number, stageIds: readonly string[]): boolean {
  const from = stageIds.indexOf(s.from);
  const until = s.until ? stageIds.indexOf(s.until) : -1;
  return stage >= Math.max(0, from) && (until < 0 || stage < until);
}

/** Una de la lista por sus pesos (`r` en [0, 1)), o null si no hay. */
function pick(list: readonly SpeciesDef[], r: number): SpeciesDef | null {
  const total = list.reduce((a, s) => a + s.weight, 0);
  if (total <= 0) return null;
  let left = r * total;
  for (const s of list) if ((left -= s.weight) < 0) return s;
  return list[list.length - 1] ?? null;
}

/** Lo que pide un grupo: su tipo, su bioma, la etapa del planeta y si es de un pueblo. */
export interface GroupWhere {
  kind: GroupKind;
  biome: string;
  stage: number;
  stageIds: readonly string[];
  tame: boolean;
}

/** La especie (no depredadora) de un grupo, o null si no hay ninguna para ese sitio y etapa. */
export function speciesFor(w: GroupWhere, r: number, data: FaunaData = FAUNA): SpeciesDef | null {
  return pick(
    data.species.filter(
      (s) =>
        s.group === w.kind &&
        !s.prey &&
        (s.tame === true) === w.tame &&
        s.biomes.includes(w.biome) &&
        inStage(s, w.stage, w.stageIds),
    ),
    r,
  );
}

/** El depredador que ronda a una manada de `prey` en ese sitio (o null si no hay ninguno). */
export function predatorFor(
  prey: SpeciesDef,
  w: Omit<GroupWhere, 'kind' | 'tame'>,
  r: number,
  data: FaunaData = FAUNA,
): SpeciesDef | null {
  return pick(
    data.species.filter(
      (s) =>
        !!s.prey?.includes(prey.id) &&
        s.biomes.includes(w.biome) &&
        inStage(s, w.stage, w.stageIds),
    ),
    r,
  );
}

/** Cuántos van en un grupo de la especie (`r` en [0, 1)). */
export function groupSize(s: SpeciesDef, r: number): number {
  const [a, b] = s.count;
  return a + Math.min(b - a, Math.floor(r * (b - a + 1)));
}

/** Subceldas que avanza cada salto (al menos una). */
export function faunaStride(s: SpeciesDef, hop: HopRules): number {
  return Math.max(1, Math.round(hop.stride * s.speed));
}

/** ¿Se desliza en vez de saltar? Los del agua nadan y los del aire vuelan; los de tierra saltan. */
export function glides(s: Pick<SpeciesDef, 'on'>): boolean {
  return s.on !== 'land';
}

/** Dónde se ve y cómo, en subceldas: posición, altura sobre el suelo y estiramiento (sx · sy = 1). */
export interface MotionPose {
  x: number;
  y: number;
  lift: number;
  sx: number;
  sy: number;
}

/**
 * Lo que nada o vuela en el momento `time`: va de (fx, fy) a (tx, ty) a ritmo constante en `cycle`
 * segundos desde `start` (sin salto ni aplastamiento) y ondula de lado a su paso, cada uno con su
 * fase. Las aves van por el aire y baten las alas.
 */
export function glidePose(
  from: { x: number; y: number; start: number } | null,
  to: { x: number; y: number },
  time: number,
  cycle: number,
  phase: number,
  air: boolean,
  facing: 1 | -1,
  f: Pick<FaunaRules, 'wave' | 'waveHz' | 'flyHeight' | 'flap' | 'flapHz'>,
): MotionPose {
  const along = from && cycle > 0 ? Math.min(1, Math.max(0, (time - from.start) / cycle)) : 1;
  const fx = from?.x ?? to.x;
  const fy = from?.y ?? to.y;
  let dx = to.x - fx;
  let dy = to.y - fy;
  const len = Math.hypot(dx, dy);
  if (len > 0) {
    dx /= len;
    dy /= len;
  } else {
    dx = facing;
    dy = 0;
  }
  const w = Math.sin(2 * Math.PI * (f.waveHz * time + phase)) * f.wave;
  const sy = air ? 1 + Math.sin(2 * Math.PI * (f.flapHz * time + phase)) * f.flap : 1;
  return {
    x: fx + (to.x - fx) * along - dy * w,
    y: fy + (to.y - fy) * along + dx * w,
    lift: air ? f.flyHeight : 0,
    sx: 1 / sy,
    sy,
  };
}

/** ¿Domestica animales una civilización de esa etapa (índice en life.stages)? */
export function domesticates(
  stage: number,
  stageIds: readonly string[],
  abilities: { domesticate: string },
): boolean {
  const from = stageIds.indexOf(abilities.domesticate);
  return from >= 0 && stage >= from;
}

/**
 * Filas que baja hacia el ecuador una manada que migra en el momento `time` (reloj de la vista):
 * nada en verano; en el invierno de su hemisferio, hasta `migrateTiles` en lo más frío. Positivo
 * es hacia el sur (la fila crece); `north` es el hemisferio de la manada.
 */
export function migrationShift(
  time: number,
  north: boolean,
  surface: Pick<SurfaceRules, 'weather'>,
  fauna: Pick<FaunaRules, 'migrateTiles'>,
): number {
  const k = surface.weather.seasonK;
  if (k <= 0) return 0;
  // seasonShiftK < 0: ese hemisferio se enfría (invierno).
  const cold = Math.max(0, -seasonShiftK(time, north, surface as SurfaceRules) / k);
  const rows = Math.round(cold * fauna.migrateTiles);
  if (rows === 0) return 0;
  return north ? rows : -rows;
}
