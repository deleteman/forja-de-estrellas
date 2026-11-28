// Clima de los planetas (fase 9, anexo 1 § 3). Puro: un número en grados que se suma a la
// temperatura de equilibrio. Lo mueven la etapa de la civilización (`drivers`), algunos sucesos
// (`pulses`: entrar en Industrial, un volcán, un impacto) y los poderes; a cada grado se cruzan
// umbrales (`thresholds`) cuyos efectos son entradas de `effects` con un tipo registrado en
// rules/climate/registry.ts. Todos los números están en data/climate.json.
import climateJson from '../../data/climate.json';
import { CLIMATE_EFFECT_KINDS } from './climate/registry';
import type { ClimateEffects, EffectSpec } from './climate/types';
import type { Rules } from './config';
import { stageIndex } from './life';

export type { BiomeShift, ClimateEffects } from './climate/types';

/** Cómo mueve el clima una etapa (desde `from`; null: sin civilización o antes de la primera). */
export interface ClimateDriver {
  from: string | null;
  /** Grados que sube por millón de años, hasta `cap`. */
  warmPerMy?: number;
  cap?: number;
  /** Grados por millón de años que vuelve hacia 0. */
  towardZeroPerMy?: number;
}

/** Un suceso del diario que mueve el clima: para siempre (`trendC`) o un tiempo (`deltaC`). */
export interface ClimatePulseRule {
  event: string;
  where?: Record<string, unknown>;
  /** Suma a la tendencia (como Calentar), sin pasar de ± cap. */
  trendC?: number;
  cap?: number;
  /** Desvío temporal: `deltaC` durante `durationMy`. Uno por `key` a la vez (el nuevo renueva). */
  key?: string;
  deltaC?: number;
  durationMy?: number;
}

export interface ClimateThreshold {
  at: number;
  effects: string[];
}

/** Cómo se ve el clima en la superficie (rules/surfaceClimate.ts). */
export interface ClimateSurfaceData {
  /** Altura (como `rel` del mapa) que sube el mar por cada nivel de `sea`. */
  seaStep: number;
  /**
   * Casquetes: bioma de hielo en tierra y en el mar; `fullRow`: parte de una fila que tiene que
   * ser hielo para contar como casquete; `altitudeLat`: cuánta latitud de más suma la altura.
   */
  caps: { land: string; sea: string; fullRow: number; altitudeLat: number };
  /** Franjas de latitud (0 ecuador, 1 polo) de los cambios de bioma. */
  bands: Record<string, [number, number]>;
}

/**
 * Un final del clima (sim/climateEndings/): llega cuando el clima pasa `sustainMy` millones de
 * años en el umbral `level` (+4 o −3; los niveles no pasan de ahí). Cada final lee sus números.
 */
export interface ClimateEndingData {
  level: number;
  sustainMy: number;
  [key: string]: number;
}

export interface ClimateData {
  evaluateMy: number;
  /** Umbral al que se avisa si el planeta tiene civilización (aún puede salvarse). */
  warnAtC?: number;
  /**
   * Margen para perder un umbral: alcanzado, se mantiene hasta que el clima baja este margen por
   * debajo (sin él, una civilización que oscila en 3,9-4 nunca sostiene +4 y el mar sube y baja).
   */
  hysteresisC?: number;
  endings: Record<string, ClimateEndingData>;
  surface: ClimateSurfaceData;
  drivers: ClimateDriver[];
  pulses: ClimatePulseRule[];
  effects: Record<string, EffectSpec>;
  thresholds: ClimateThreshold[];
}

export const CLIMATE = climateJson as unknown as ClimateData;

/** Un desvío temporal del clima (un volcán, un invierno de impacto) hasta el año `until`. */
export interface ClimateOffset {
  key: string;
  deltaC: number;
  until: number;
}

/**
 * Qué mueve el clima en la etapa `stage` (id; null sin civilización): de los drivers (en orden de
 * etapa en climate.json), el último cuyo `from` ya se alcanzó.
 */
export function driverFor(stage: string | null, rules: Rules, data = CLIMATE): ClimateDriver {
  const at = stage === null ? -1 : stageIndex(stage, rules);
  let out: ClimateDriver = { from: null };
  for (const d of data.drivers) {
    if ((d.from === null ? -1 : stageIndex(d.from, rules)) <= at) out = d;
  }
  return out;
}

/** La tendencia tras `years` con ese driver: sube hasta su tope o vuelve hacia 0. */
export function driftClimate(trend: number, driver: ClimateDriver, years: number): number {
  const my = Math.max(0, years) / 1e6;
  if (driver.warmPerMy) {
    const cap = driver.cap ?? Infinity;
    return trend >= cap ? trend : Math.min(cap, trend + driver.warmPerMy * my);
  }
  const step = (driver.towardZeroPerMy ?? 0) * my;
  if (trend > 0) return Math.max(0, trend - step);
  if (trend < 0) return Math.min(0, trend + step);
  return 0;
}

/**
 * Hacia dónde va el clima con ese driver: 1 sube, −1 baja y 0 se queda (lo que la etapa hará en
 * la próxima comprobación, `evaluateMy`). Es la flecha de «Clima: +2 °C ↑» en la ficha.
 */
export function climateTrend(trend: number, driver: ClimateDriver, data = CLIMATE): -1 | 0 | 1 {
  const next = driftClimate(trend, driver, data.evaluateMy * 1e6);
  return next > trend ? 1 : next < trend ? -1 : 0;
}

/** ¿Hay que avisar al jugador de este cruce? (subir a `warnAtC` con civilización en el planeta). */
export function climateWarns(at: number, up: boolean, hasCiv: boolean, data = CLIMATE): boolean {
  return up && hasCiv && data.warnAtC !== undefined && at === data.warnAtC;
}

/** El clima de ahora: tendencia + desvíos que no han acabado. */
export function climateTotal(trend: number, offsets: readonly ClimateOffset[] = []): number {
  return offsets.reduce((s, o) => s + o.deltaC, trend);
}

/** Quita los desvíos que ya acabaron en `year`. */
export function activeOffsets(offsets: readonly ClimateOffset[], year: number): ClimateOffset[] {
  return offsets.filter((o) => o.until > year);
}

/** Añade un desvío; si ya hay uno con la misma clave, lo renueva (no se apilan). */
export function addOffset(
  offsets: readonly ClimateOffset[],
  key: string,
  deltaC: number,
  until: number,
): ClimateOffset[] {
  return [...offsets.filter((o) => o.key !== key), { key, deltaC, until }];
}

/** Suma a la tendencia sin pasar de ± cap. */
export function pushTrend(trend: number, deltaC: number, cap = Infinity): number {
  if (deltaC > 0) return trend >= cap ? trend : Math.min(cap, trend + deltaC);
  if (deltaC < 0) return trend <= -cap ? trend : Math.max(-cap, trend + deltaC);
  return trend;
}

/**
 * El umbral más lejano de 0 que alcanza ese clima (0 si ninguno). Con +2,7 °C es 2; con −1 °C
 * justo, −1.
 */
export function climateLevel(climate: number, data = CLIMATE): number {
  let level = 0;
  for (const t of data.thresholds) {
    if (t.at > 0 && climate >= t.at && t.at > level) level = t.at;
    if (t.at < 0 && climate <= t.at && t.at < level) level = t.at;
  }
  return level;
}

/**
 * El umbral del planeta tras moverse el clima, partiendo del que tenía (`prev`): hacia fuera se
 * alcanza al llegar; hacia 0 solo se pierde al bajar `hysteresisC` por debajo de él. Con +4 y
 * 0,5 de margen, 3,6 °C sigue siendo +4 y 3,4 °C ya es +3.
 */
export function heldClimateLevel(prev: number, climate: number, data = CLIMATE): number {
  const raw = climateLevel(climate, data);
  const h = data.hysteresisC ?? 0;
  if (prev === 0 || h <= 0) return raw;
  if (prev > 0 ? raw >= prev : raw <= prev) return raw;
  const kept = climateLevel(prev > 0 ? climate + h : climate - h, data);
  if (prev > 0) return kept > 0 ? Math.min(kept, prev) : raw;
  return kept < 0 ? Math.max(kept, prev) : raw;
}

/** Los umbrales alcanzados, de 0 hacia fuera (a +3: +1, +2 y +3). */
export function reachedThresholds(climate: number, data = CLIMATE): ClimateThreshold[] {
  const level = climateLevel(climate, data);
  if (level === 0) return [];
  return data.thresholds
    .filter((t) => (level > 0 ? t.at > 0 && t.at <= level : t.at < 0 && t.at >= level))
    .sort((a, b) => Math.abs(a.at) - Math.abs(b.at));
}

/**
 * Los umbrales que se cruzan al pasar de `before` a `after`, en el orden en que se cruzan, con el
 * sentido (`up`: alejándose de 0, el efecto empieza; si no, acaba).
 */
export function crossedThresholds(
  before: number,
  after: number,
  data = CLIMATE,
): { at: number; up: boolean }[] {
  const a = climateLevel(before, data);
  const b = climateLevel(after, data);
  if (a === b) return [];
  const all = data.thresholds.map((t) => t.at);
  const inside = (lvl: number, at: number) =>
    lvl > 0 ? at > 0 && at <= lvl : lvl < 0 && at < 0 && at >= lvl;
  const lost = all.filter((at) => inside(a, at) && !inside(b, at));
  const gained = all.filter((at) => inside(b, at) && !inside(a, at));
  return [
    ...lost.sort((x, y) => Math.abs(y) - Math.abs(x)).map((at) => ({ at, up: false })),
    ...gained.sort((x, y) => Math.abs(x) - Math.abs(y)).map((at) => ({ at, up: true })),
  ];
}

export function noEffects(): ClimateEffects {
  return { caps: 1, sea: 0, biomes: [], coastLost: false, harvestLost: [], popFactor: 1 };
}

/** Lo que el clima le hace al planeta: los efectos de cada umbral alcanzado, en orden. */
export function climateEffects(climate: number, data = CLIMATE): ClimateEffects {
  const acc = noEffects();
  for (const t of reachedThresholds(climate, data)) {
    for (const id of t.effects) {
      const spec = data.effects[id];
      const kind = spec && CLIMATE_EFFECT_KINDS[spec.kind];
      if (kind) kind.apply(acc, spec);
    }
  }
  return acc;
}

/** Los ids de efecto que trae un umbral (para la historia y las pruebas). */
export function thresholdEffects(at: number, data = CLIMATE): string[] {
  return data.thresholds.find((t) => t.at === at)?.effects ?? [];
}

/** ¿Lleva el planeta `sustainMy` millones de años en el umbral del final? */
export function sustained(
  level: number,
  since: number | undefined,
  year: number,
  ending: ClimateEndingData,
): boolean {
  return level === ending.level && since !== undefined && year - since >= ending.sustainMy * 1e6;
}

/**
 * ¿Está en la parte interior de la zona templada? `share` = 0,5 es la mitad más cercana a la
 * estrella (la zona va de habitable[0] a habitable[1] × √L).
 */
export function innerTemperate(
  distanceAU: number,
  luminosity: number,
  share: number,
  rules: Rules,
): boolean {
  if (luminosity <= 0) return false;
  const [inner, outer] = rules.planets.habitable as [number, number];
  const d = distanceAU / Math.sqrt(luminosity);
  return d >= inner && d <= inner + share * (outer - inner);
}

/**
 * Clima del invernadero descontrolado en el año `year`: sube en línea recta desde `fromC` hasta
 * `targetC` entre `start` y `until`.
 */
export function greenhouseClimate(
  g: { start: number; until: number; fromC: number },
  targetC: number,
  year: number,
): number {
  const span = g.until - g.start;
  const t = span <= 0 ? 1 : Math.min(1, Math.max(0, (year - g.start) / span));
  return g.fromC + (targetC - g.fromC) * t;
}
