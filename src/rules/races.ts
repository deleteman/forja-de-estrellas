// Razas de las civilizaciones (deseo del diseñador). Cada raza está en data/races.json: con qué
// peso sale según el planeta donde nace, en qué clima vive a gusto, cómo inclina los ritmos de la
// civilización (los mismos que la personalidad) y los rasgos de su retrato. Funciones puras: la
// raza se elige una vez al nacer; los rasgos del retrato salen siempre de la misma semilla.
import racesJson from '../../data/races.json';
import { hashSeed, seededRandom } from './names';

export interface RaceBias {
  /** Se suma a la probabilidad de aliarse. */
  alliance: number;
  /** Multiplican el tiempo entre colonias y entre elementos de laboratorio (menos = más rápido). */
  expansionPace: number;
  labPace: number;
}

export interface RaceLook {
  heads: string[];
  skin: string[];
  /** Cuántos ojos puede tener (se elige uno de la lista: repetir un número lo hace más probable). */
  eyes: number[];
  eyeShapes: string[];
  eyeColors: string[];
  hairChance: number;
  hairStyles: string[];
  hairColors: string[];
  /** Altura de 0 a 1 (mínimo y máximo): cuánto asoma la cabeza en el retrato. */
  height: [number, number];
  /** Detalles que siempre tiene: orejas, nariz, escamas, antenas... (render/portrait/). */
  features: string[];
}

export interface Race {
  id: string;
  label: string;
  weight: number;
  /** Multiplica la esperanza de vida de la gente (rules.surface.people.lifespan); sin él, 1. */
  lifespan?: number;
  /** Multiplica el peso en los planetas de ese tipo (los que no salen, ×1). */
  planetTypes: Record<string, number>;
  /** Temperatura (K) en la que vive a gusto: [mínima, máxima]. */
  climateK: [number, number];
  bias: RaceBias;
  look: RaceLook;
}

export interface RacesData {
  /** Cuánto más sale una raza en un planeta de su clima. */
  climateBias: number;
  races: Race[];
}

export const RACES = racesJson as unknown as RacesData;

/**
 * Lo que mide alguien de esa raza (de `look.height`: mínimo y máximo, 1 = un humano alto), con su
 * propia semilla. La usa la gente de la superficie para encoger su sprite (un gris, 0,55-0,75).
 */
export function raceHeight(race: Race, seed: number): number {
  const [lo, hi] = race.look.height;
  return lo + (hi - lo) * seededRandom(hashSeed(seed, 0x4e16))();
}

/** La raza con ese id (la primera si no existe). */
export function raceOf(id: string | undefined, data: RacesData = RACES): Race {
  return data.races.find((r) => r.id === id) ?? data.races[0]!;
}

/** ¿Vive a gusto a esa temperatura? */
export function raceTolerates(race: Race, tempK: number): boolean {
  return tempK >= race.climateK[0] && tempK <= race.climateK[1];
}

/** Peso de cada raza en un planeta de ese tipo y temperatura. */
export function raceWeights(planetType: string, tempK: number, data: RacesData = RACES): number[] {
  return data.races.map((r) => {
    const type = r.planetTypes[planetType] ?? 1;
    const climate = raceTolerates(r, tempK) ? data.climateBias : 1;
    return Math.max(0, r.weight * type * climate);
  });
}

/** Elige la raza con un número al azar de 0 a 1, según los pesos del planeta. */
export function pickRace(
  roll: number,
  planetType: string,
  tempK: number,
  data: RacesData = RACES,
): Race {
  const weights = raceWeights(planetType, tempK, data);
  const total = weights.reduce((a, b) => a + b, 0);
  if (total <= 0) return data.races[0]!;
  let left = Math.min(0.999999, Math.max(0, roll)) * total;
  for (let i = 0; i < weights.length; i++) {
    left -= weights[i]!;
    if (left < 0) return data.races[i]!;
  }
  return data.races[data.races.length - 1]!;
}

/** Lo que se ve en el retrato de una civilización. */
export interface Traits {
  race: string;
  head: string;
  skin: string;
  eyes: number;
  eyeShape: string;
  eyeColor: string;
  hair: string | null;
  hairColor: string;
  /** 0..1 */
  height: number;
  features: string[];
}

function pick<T>(list: readonly T[], rnd: () => number, fallback: T): T {
  if (list.length === 0) return fallback;
  return list[Math.floor(rnd() * list.length) % list.length]!;
}

/** Los rasgos del retrato: siempre los mismos para la misma raza y semilla. */
export function makeTraits(race: Race, seed: number): Traits {
  const rnd = seededRandom(hashSeed(seed, 0x7ace));
  const l = race.look;
  const hairy = l.hairStyles.length > 0 && rnd() < l.hairChance;
  const [h0, h1] = l.height;
  return {
    race: race.id,
    head: pick(l.heads, rnd, 'round'),
    skin: pick(l.skin, rnd, '#c8a080'),
    eyes: Math.max(1, Math.min(4, pick(l.eyes, rnd, 2))),
    eyeShape: pick(l.eyeShapes, rnd, 'dot'),
    eyeColor: pick(l.eyeColors, rnd, '#202020'),
    hair: hairy ? pick(l.hairStyles, rnd, 'short') : null,
    hairColor: pick(l.hairColors, rnd, '#202020'),
    height: h0 + (h1 - h0) * rnd(),
    features: [...l.features],
  };
}
