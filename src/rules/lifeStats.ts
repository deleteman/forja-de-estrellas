// Estadísticas de la vida de un planeta (pestaña «Vida» de la ficha, fase 5). Funciones puras: lo
// del terreno sale del mapa y de la capa de vida de la superficie; lo vivido, de su historia. Qué
// se cuenta de la historia es una tabla (HISTORY_COUNTS): añadir un recuento es una entrada.
import type { SurfaceRules } from './config';
import { SURFACE, latitude, tileTemp, type BiomeDef, type SurfaceMap } from './surface';
import type { LifeLayer } from './surfaceLife';

export interface BiomeShare {
  label: string;
  color: string;
  share: number;
}

export interface SurfaceStats {
  /** Fracciones de tierra y mar (0..1). */
  land: number;
  sea: number;
  /** Biomas por superficie (lo que ha crecido cuenta como bosque o pasto), de más a menos. */
  biomes: BiomeShare[];
  minK: number;
  maxK: number;
  craters: number;
  /** Tierra con bosque o pasto y mar con microbios (0..1). */
  plants: number;
  microbes: number;
  /** Parte de la tierra de cada civilización (0..1). */
  territory: Record<number, number>;
  /** Ciudades de cada civilización. */
  cities: Record<number, number>;
}

export function surfaceStats(
  map: SurfaceMap,
  layer: Pick<LifeLayer, 'cities' | 'growth' | 'microbes' | 'owner'>,
  s: SurfaceRules,
  biomes: readonly BiomeDef[] = SURFACE.biomes,
): SurfaceStats {
  const n = map.cols * map.rows;
  const counts = new Map<string, BiomeShare>();
  const territory: Record<number, number> = {};
  const cities: Record<number, number> = {};
  let minK = Infinity;
  let maxK = -Infinity;
  let craters = 0;
  let grown = 0;
  let tinted = 0;
  const landCount = n - map.seaCount;
  for (let k = 0; k < n; k++) {
    const g = layer.growth[k]!;
    const b = biomes[g >= 0 ? g : map.biome[k]!];
    if (b) {
      // Biomas con el mismo nombre (dos desiertos) cuentan juntos.
      const entry = counts.get(b.label) ?? { label: b.label, color: b.color, share: 0 };
      entry.share += 1 / n;
      counts.set(b.label, entry);
      if (b.id === 'crater') craters++;
    }
    if (g >= 0) grown++;
    if (layer.microbes[k]) tinted++;
    const owner = layer.owner[k]!;
    if (owner && map.rel[k]! >= 0) territory[owner] = (territory[owner] ?? 0) + 1;
    const t = tileTemp(map.tempK, latitude(Math.floor(k / map.cols), map.rows), map.rel[k]!, s);
    minK = Math.min(minK, t);
    maxK = Math.max(maxK, t);
  }
  for (const id of Object.keys(territory)) {
    territory[Number(id)] = landCount > 0 ? territory[Number(id)]! / landCount : 0;
  }
  for (const c of layer.cities) cities[c.civId] = (cities[c.civId] ?? 0) + 1;
  return {
    land: n > 0 ? landCount / n : 0,
    sea: n > 0 ? map.seaCount / n : 0,
    biomes: [...counts.values()].sort((a, b) => b.share - a.share),
    minK: Number.isFinite(minK) ? minK : map.tempK,
    maxK: Number.isFinite(maxK) ? maxK : map.tempK,
    craters,
    plants: landCount > 0 ? grown / landCount : 0,
    microbes: map.seaCount > 0 ? tinted / map.seaCount : 0,
    territory,
    cities,
  };
}

/** Una línea de la historia, con lo que hace falta para contarla. */
export interface HistoryFact {
  kind: string;
  from?: string;
  cause?: string;
}

/** Lo que se cuenta de lo vivido. */
export const HISTORY_COUNTS: ReadonlyArray<{
  id: string;
  label: string;
  match(h: HistoryFact): boolean;
}> = [
  { id: 'extinctions', label: 'Extinciones', match: (h) => h.kind === 'extinct' },
  { id: 'mutations', label: 'Mutaciones', match: (h) => h.kind === 'mutation' },
  { id: 'survived', label: 'Catástrofes resistidas', match: (h) => h.kind === 'survived' },
  {
    id: 'wars',
    label: 'Guerras perdidas',
    match: (h) => h.kind === 'conquered' || (h.kind === 'civ_end' && h.cause === 'war'),
  },
  {
    id: 'collapses',
    label: 'Colapsos',
    match: (h) => h.kind === 'civ_stage' && h.from === 'down' && h.cause === 'collapse',
  },
  { id: 'nuclear', label: 'Guerras nucleares', match: (h) => h.kind === 'nuclear' },
];

export function historyCounts(history: readonly HistoryFact[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const c of HISTORY_COUNTS) out[c.id] = history.filter((h) => c.match(h)).length;
  return out;
}

/** El origen de la vida actual: la última entrada `life` de la historia. */
export function lifeOrigin<T extends HistoryFact>(history: readonly T[]): T | undefined {
  for (let i = history.length - 1; i >= 0; i--) if (history[i]!.kind === 'life') return history[i];
  return undefined;
}
