// Leyes del universo (sección 9 del GDD): qué leyes hay, sus límites y lo que se deriva de ellas.
// Puro: las reglas que las usan leen siempre `rules.laws`; aquí solo se describen y se combinan.
import type { Rules } from './config';
import { COMPOSITION_LENGTH } from './groups';

export type Laws = Rules['laws'];
export type SliderLaw = 'gravity' | 'fusion' | 'starPace' | 'lifeEase' | 'initialMetallicity';
export type SwitchLaw = 'dangerousSupernovae' | 'civilizations' | 'decay' | 'chaos';

/**
 * Deslizadores e interruptores, en el orden de la pantalla. Una ley nueva es una línea más (y su
 * texto en data/laws.json).
 */
export const SLIDERS: readonly { id: SliderLaw }[] = [
  { id: 'gravity' },
  { id: 'fusion' },
  { id: 'starPace' },
  { id: 'lifeEase' },
  { id: 'initialMetallicity' },
];

export const SWITCHES: readonly { id: SwitchLaw }[] = [
  { id: 'dangerousSupernovae' },
  { id: 'civilizations' },
  { id: 'decay' },
  { id: 'chaos' },
];

/** Una copia de las leyes (para guardarlas con el mundo sin compartir el objeto). */
export function copyLaws(laws: Laws): Laws {
  return { ...laws };
}

/** Valor de un deslizador ajustado a su rango y a su paso (sin restos de coma flotante). */
export function clampLaw(id: SliderLaw, value: number, rules: Rules): number {
  const lim = rules.lawLimits[id];
  if (!lim) return value;
  const stepped = lim.min + Math.round((value - lim.min) / lim.step) * lim.step;
  const clamped = Math.min(lim.max, Math.max(lim.min, stepped));
  return Math.round(clamped * 1000) / 1000;
}

/** Leyes que no están en su valor normal (los de rules.json). */
export function alteredLaws(laws: Laws, normal: Laws): string[] {
  return (Object.keys(normal) as Array<keyof Laws>).filter((k) => laws[k] !== normal[k]);
}

/** ¿Hay alguna ley fuera de su valor normal? (el asterisco de los logros). */
export function lawsAltered(laws: Laws, normal: Laws): boolean {
  return alteredLaws(laws, normal).length > 0;
}

/** El tamaño de un mapa: columnas y filas (en el infinito, la zona del principio). */
export interface MapSize {
  cols: number;
  rows: number;
  /** Sin bordes (map.infinite). */
  infinite?: boolean;
}

/** Valor de la ley «Tamaño del mapa» que es el infinito (justo después de los tamaños). */
export function infiniteSizeIndex(rules: Rules): number {
  return rules.map.sizes.length;
}

/** Columnas y filas del mapa según la ley «Tamaño del mapa». */
export function mapSizeFor(rules: Rules): MapSize {
  const sizes = rules.map.sizes;
  const i = Math.min(sizes.length, Math.max(0, Math.round(rules.laws.mapSize)));
  if (i === sizes.length) {
    const inf = rules.map.infinite;
    return { cols: inf.cols, rows: inf.rows, infinite: true };
  }
  const [cols, rows] = sizes[i] ?? [];
  return cols && rows ? { cols, rows } : { cols: rules.map.cols, rows: rules.map.rows };
}

/** Valor de la ley para un mapa (el infinito incluido; -1 si no es ninguno de los de ahora). */
export function mapSizeIndexOf(rules: Rules, cols: number, rows: number, infinite = false): number {
  if (infinite) return infiniteSizeIndex(rules);
  return rules.map.sizes.findIndex(([c, r]) => c === cols && r === rows);
}

/**
 * ¿Es este tamaño uno de los que puede tener un mapa? (para leer partidas y escenarios). Valen
 * también los de antes (`legacySizes`) y la zona del infinito.
 */
export function isMapSize(rules: Rules, cols: number, rows: number, infinite = false): boolean {
  if (infinite) return cols === rules.map.infinite.cols && rows === rules.map.infinite.rows;
  const same = ([c, r]: number[]) => c === cols && r === rows;
  return rules.map.sizes.some(same) || rules.map.legacySizes.some(same);
}

/** Texto de un tamaño: «128 × 96» o «infinito». */
export function mapSizeLabel(size: MapSize): string {
  return size.infinite ? 'infinito' : `${size.cols} × ${size.rows}`;
}

/**
 * Las reglas de una partida: las de rules.json con sus leyes (el mismo objeto que guarda el mundo,
 * así cambiarlas en caliente llega a toda la simulación) y el tamaño de su mapa.
 */
export function withLaws(base: Rules, laws: Laws, map?: { cols: number; rows: number }): Rules {
  const size = map ? { cols: map.cols, rows: map.rows } : mapSizeFor({ ...base, laws });
  return { ...base, laws, map: { ...base.map, cols: size.cols, rows: size.rows } };
}

/**
 * Lo que pinta el Pincel: el gas primordial mezclado con el «de nuestro barrio» según la
 * metalicidad inicial (0 = solo hidrógeno y helio; 1 = como el gas del Sol).
 */
export function paintMix(rules: Rules): number[] {
  const m = Math.min(1, Math.max(0, rules.laws.initialMetallicity));
  const out = new Array<number>(COMPOSITION_LENGTH).fill(0);
  for (let g = 0; g < COMPOSITION_LENGTH; g++) {
    const a = rules.gas.primordial[g] ?? 0;
    const b = rules.gas.neighborhood[g] ?? 0;
    out[g] = a * (1 - m) + b * m;
  }
  return out;
}

/**
 * Orígenes (`source` de elements.json) cuyos elementos ya están en el gas de partida con esta
 * metalicidad inicial.
 */
export function initialSources(rules: Rules): string[] {
  const m = rules.laws.initialMetallicity;
  if (m <= 0) return [];
  return rules.gas.neighborhoodSources.filter((f) => m >= f.from).map((f) => f.source);
}
