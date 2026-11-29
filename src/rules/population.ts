// Población de un planeta (fase 5, pedido del diseñador). Pura y derivada: sale de las ciudades
// de cada pueblo, de las casillas con vida compleja y del mar teñido por los microbios. Los números
// están en rules.json (`life.population`). También la gráfica de la población en el tiempo: unas
// pocas muestras, cada vez más espaciadas, para que la partida no crezca.
import type { PopulationRules, Rules } from './config';

/** Un pueblo en el planeta: etapas desde Tribus, lo que lleva de su etapa (0..1) y ciudades. */
export interface PeoplePopulation {
  civId: number;
  rel: number;
  progress: number;
  cities: number;
}

export interface PopulationInput {
  peoples: PeoplePopulation[];
  /** Casillas de tierra con vida compleja y de mar con microbios. */
  complexTiles: number;
  microbeTiles: number;
  /** Habitantes por ciudad × density (las supertierras, más; sin él, 1). */
  density?: number;
}

export interface Population {
  /** Seres inteligentes: total y por civilización. */
  intelligent: number;
  byCiv: Record<number, number>;
  animals: number;
  microbes: number;
}

/**
 * Habitantes de una ciudad en la etapa `rel` (desde Tribus), creciendo con lo que lleva de etapa:
 * del valor de la anterior al de la suya (la primera empieza en firstCityShare).
 */
export function cityPopulation(rel: number, progress: number, p: PopulationRules): number {
  const list = p.perCity;
  if (rel < 0 || list.length === 0) return 0;
  const now = list[Math.min(rel, list.length - 1)]!;
  const before = rel === 0 ? now * p.firstCityShare : list[Math.min(rel - 1, list.length - 1)]!;
  const t = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 1));
  return Math.round(before + (now - before) * t);
}

export function planetPopulation(input: PopulationInput, rules: Rules): Population {
  const p = rules.life.population;
  const byCiv: Record<number, number> = {};
  let intelligent = 0;
  const density = input.density ?? 1;
  for (const pp of input.peoples) {
    const n = Math.round(
      Math.max(0, pp.cities) * cityPopulation(pp.rel, pp.progress, p) * density,
    );
    byCiv[pp.civId] = (byCiv[pp.civId] ?? 0) + n;
    intelligent += n;
  }
  return {
    intelligent,
    byCiv,
    animals: Math.max(0, Math.round(input.complexTiles)) * p.animalsPerTile,
    microbes: Math.max(0, Math.round(input.microbeTiles)) * p.microbesPerTile,
  };
}

/** ¿Es una caída brusca (en rojo)? Baja más de dropShare de lo que había. */
export function isSharpDrop(before: number, after: number, rules: Rules): boolean {
  return before > 0 && after < before * (1 - rules.life.population.dropShare);
}

const SUPERSCRIPT = '⁰¹²³⁴⁵⁶⁷⁸⁹';

/**
 * Número corto: «850», «12 mil», «3,4 millones», «2 mil millones» y, desde el billón,
 * notación científica con superíndice («10²⁷», «3·10²⁶»).
 */
export function shortCount(n: number): string {
  const v = Math.max(0, Math.round(n));
  const one = (x: number) => {
    const s = x >= 10 ? String(Math.round(x)) : (Math.round(x * 10) / 10).toString();
    return s.replace('.', ',');
  };
  if (v < 1000) return String(v);
  if (v < 1e6) return `${one(v / 1e3)} mil`;
  if (v < 1e9) return `${one(v / 1e6)} millones`;
  if (v < 1e12) return `${one(v / 1e9)} mil millones`;
  const exp = Math.floor(Math.log10(v));
  const mant = Math.round(v / 10 ** exp);
  const sup = [...String(exp)].map((d) => SUPERSCRIPT[Number(d)]).join('');
  return mant === 1 ? `10${sup}` : `${mant}·10${sup}`;
}

/**
 * Muestras de un planeta: [año, inteligentes, animales, clima en °C]. El clima falta en las
 * muestras de antes de la fase 9 (partidas viejas): la gráfica de clima las salta.
 */
export type PopulationSample = [number, number, number, number?];

export interface PlanetStats {
  samples: PopulationSample[];
  /** Años entre muestras (se dobla cada vez que se llena). */
  every: number;
  /** Máxima población inteligente alcanzada. */
  max: number;
  /**
   * false: el planeta no ha tenido vida en ninguna muestra (solo se apunta por el clima). Sin él
   * (partidas viejas y planetas que la han tenido), sí la tuvo.
   */
  lived?: false;
}

/**
 * Añade una muestra si toca (han pasado `every` años desde la última). Si pasa de `samples`
 * muestras, se queda con una de cada dos y dobla el espaciado: siempre cubren toda la historia.
 * Devuelve las estadísticas nuevas (no cambia las de entrada).
 */
export function addSample(
  stats: PlanetStats | undefined,
  sample: PopulationSample,
  baseEvery: number,
  rules: Rules,
): PlanetStats {
  const s: PlanetStats = stats
    ? { ...stats, samples: [...stats.samples] }
    : { samples: [], every: Math.max(1, baseEvery), max: 0 };
  s.max = Math.max(s.max, sample[1]);
  const last = s.samples[s.samples.length - 1];
  if (last && sample[0] - last[0] < s.every) return s;
  s.samples.push(sample);
  const cap = Math.max(2, rules.life.population.samples);
  if (s.samples.length > cap) {
    s.samples = s.samples.filter((_, i) => i % 2 === 0 || i === s.samples.length - 1);
    s.every *= 2;
  }
  return s;
}
