// Reglas puras de las lunas (anexo 1 § 2): cuántas nacen alrededor de cada planeta, su marea,
// si esconden un océano bajo el hielo, de qué están hechas, cuánto pesan y a qué distancia giran.
// Los números están en data/moons.json; el azar (0..1) lo pone quien llama, con su propia semilla.
import moonsJson from '../../data/moons.json';
import { normalizeBars, type Bars, type PlanetClass } from './planets';

/** Calor de marea de una luna de gigante: alto en la primera, medio en la segunda, nada después. */
export type Tide = 'high' | 'medium' | 'none';

export interface MoonRules {
  /** [mínimo, máximo] de lunas al nacer, por tipo de planeta y si no, por clase. */
  count: Record<string, [number, number]>;
  /** El azar se eleva a este número: las pocas lunas son más probables. */
  countPower: number;
  /** Parte de los gases del planeta que se queda en sus lunas. */
  gasKeep: number;
  /** Agua mínima de una luna nacida más allá de la línea de hielo (y la que pide la helada). */
  icyWater: number;
  tide: { levels: Tide[]; oceanChance: Record<string, number> };
  /** Masa en Tierras de las pequeñas (min..max) y de la grande, en parte de la de su planeta. */
  mass: { min: number; max: number; bigShare: number };
  /**
   * Órbita en radios del planeta: la primera a firstRadii, cada una × spacing (± jitter). Lo que
   * tarda en dar la vuelta (Kepler): `periodDaysAtOneRadius` días a un radio terrestre de una Tierra.
   */
  orbit: {
    firstRadii: number;
    spacing: number;
    jitter: number;
    periodDaysAtOneRadius: number;
    earthRadiusKm: number;
  };
  /**
   * Vida bajo el hielo: años de estabilidad, etapa tope, etapa desde la que brilla por las grietas
   * (y se sabe que hay océano), etapa de la civilización que lo sondea y catástrofes que no la tocan.
   */
  underIce: {
    stableMy: number;
    maxStage: string;
    glowStage: string;
    probeFrom: string;
    immuneTo: string[];
  };
  types: Record<string, { label: string; color: string }>;
}

export const MOONS = moonsJson as unknown as MoonRules;

/** Lo que cambia el tipo de una luna además de lo de cualquier planeta (PlanetFacts.moon). */
export interface MoonFacts {
  tide: Tide;
  /** Tiene un océano bajo el hielo (se tira al nacer, según su marea). */
  ocean: boolean;
  /** La luna grande de un choque medio. */
  big: boolean;
}

/** Lunas al nacer, entre el mínimo y el máximo de su tipo de planeta (o de su clase). */
export function moonCount(
  planetType: string,
  cls: PlanetClass,
  roll: number,
  m: MoonRules = MOONS,
): number {
  const [min, max] = m.count[planetType] ?? m.count[cls] ?? [0, 0];
  const n = min + Math.floor(Math.pow(roll, m.countPower) * (max - min + 1));
  return Math.min(max, Math.max(min, n));
}

/** Marea de la luna número `index` (0 = la más cercana): solo las de un gigante la tienen. */
export function tideOf(index: number, hostCls: PlanetClass, m: MoonRules = MOONS): Tide {
  if (hostCls !== 'giant') return 'none';
  return m.tide.levels[index] ?? 'none';
}

/** ¿Esconde un océano bajo el hielo? Con marea alta, oceanChance.high; con media, .medium. */
export function rollsOcean(tide: Tide, roll: number, m: MoonRules = MOONS): boolean {
  return roll < (m.tide.oceanChance[tide] ?? 0);
}

/**
 * Composición de una luna: la de su planeta con menos gases (gasKeep). Más allá de la línea de
 * hielo es helada: el agua llega al menos a icyWater.
 */
export function moonBars(host: Bars, icy: boolean, m: MoonRules = MOONS): Bars {
  const bars = normalizeBars({ ...host, gases: host.gases * m.gasKeep });
  if (!icy || bars.water >= m.icyWater) return bars;
  const rest = 1 - bars.water;
  const k = rest > 0 ? (1 - m.icyWater) / rest : 0;
  return normalizeBars({
    iron: bars.iron * k,
    rock: bars.rock * k,
    water: m.icyWater,
    gases: bars.gases * k,
    carbon: bars.carbon * k,
  });
}

/** Masa de una luna pequeña en Tierras. */
export function moonMass(roll: number, m: MoonRules = MOONS): number {
  return m.mass.min + (m.mass.max - m.mass.min) * roll;
}

/** Masa de la luna grande de un choque: una parte de la de su planeta. */
export function bigMoonMass(hostMass: number, m: MoonRules = MOONS): number {
  return hostMass * m.mass.bigShare;
}

/** Radio de la órbita de la luna número `index`, en radios de su planeta. */
export function moonOrbitRadii(index: number, roll: number, m: MoonRules = MOONS): number {
  const o = m.orbit;
  return o.firstRadii * Math.pow(o.spacing, index) * (1 + o.jitter * (roll * 2 - 1));
}

/**
 * Días que tarda una luna en dar la vuelta a su planeta (Kepler: P ∝ √(a³ / M)), con su órbita en
 * radios del planeta y el planeta en radios y masas de la Tierra. La Luna (60 radios) da 27 días.
 */
export function moonOrbitDays(
  orbitRadii: number,
  hostRadius: number,
  hostMass: number,
  m: MoonRules = MOONS,
): number {
  const a = orbitRadii * hostRadius;
  return m.orbit.periodDaysAtOneRadius * Math.sqrt((a * a * a) / Math.max(hostMass, 1e-9));
}

/** Distancia de la luna al centro de su planeta, en kilómetros. */
export function moonDistanceKm(
  orbitRadii: number,
  hostRadius: number,
  m: MoonRules = MOONS,
): number {
  return orbitRadii * hostRadius * m.orbit.earthRadiusKm;
}

/** Lo que sale al nacer cada luna, ordenadas de dentro afuera. */
export interface MoonSeed {
  orbit: number;
  angle: number;
  tide: Tide;
  ocean: boolean;
  mass: number;
  bars: Bars;
}

/** Las `count` lunas de un planeta, con el azar `rnd` (semilla propia del planeta). */
export function makeMoons(
  host: { cls: PlanetClass; bars: Bars },
  count: number,
  icy: boolean,
  rnd: () => number,
  m: MoonRules = MOONS,
): MoonSeed[] {
  const out: MoonSeed[] = [];
  for (let i = 0; i < count; i++) {
    const tide = tideOf(i, host.cls, m);
    out.push({
      orbit: moonOrbitRadii(i, rnd(), m),
      angle: rnd() * Math.PI * 2,
      tide,
      ocean: icy && rollsOcean(tide, rnd(), m),
      mass: moonMass(rnd(), m),
      bars: moonBars(host.bars, icy, m),
    });
  }
  return out;
}
