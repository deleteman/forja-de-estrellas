// El clima sobre la superficie (fase 9, anexo 1 § 3). Puro: el mapa sale de generateSurface con el
// mar ya movido (`seaShift`) y aquí se le aplican los casquetes que crecen o menguan y los biomas
// que cambian por franja de latitud. Lo pintado a mano no se toca. Los números están en
// data/climate.json (`surface`); los cambios de cada umbral, en sus `effects`.
import { CLIMATE, climateEffects, type ClimateData, type ClimateSurfaceData } from './climate';
import type { SurfaceRules } from './config';
import {
  SURFACE,
  biomeFits,
  biomeIndex,
  generateSurface,
  latitude,
  tileTemp,
  type BiomeDef,
  type SurfaceClimate,
  type SurfaceInput,
  type SurfaceMap,
} from './surface';
import { growthBiome, isFertile } from './surfaceLife';

/** Lo que el clima de ese umbral (`climateLevel` del planeta) le hace al mapa; nada si es 0. */
export function surfaceClimateOf(level: number, data: ClimateData = CLIMATE): SurfaceClimate | undefined {
  if (!level) return undefined;
  const fx = climateEffects(level, data);
  const S = data.surface;
  return {
    seaShift: fx.sea * S.seaStep,
    caps: fx.caps,
    shifts: fx.biomes.map((b) => ({ from: b.from, to: b.to, lat: S.bands[b.band] ?? [0, 1] })),
  };
}

/** Una clave corta del clima del mapa (para saber cuándo rehacerlo). */
export function surfaceClimateKey(c: SurfaceClimate | undefined): string {
  if (!c) return '';
  return `${c.seaShift}:${c.caps}:${c.shifts.map((f) => `${f.from}>${f.to}`).join(',')}`;
}

/** El mapa de la superficie con el clima encima (lo que se ve y lo que usa la simulación). */
export function surfaceWithClimate(
  input: SurfaceInput,
  s: SurfaceRules,
  biomes: readonly BiomeDef[] = SURFACE.biomes,
  data: ClimateSurfaceData = CLIMATE.surface,
): SurfaceMap {
  const map = generateSurface(input, s, biomes);
  if (input.climate && !map.banded) applyClimate(map, input, input.climate, s, biomes, data);
  return map;
}

/**
 * Latitud desde la que hay casquete en el mapa tal como salió: la fila más cercana al ecuador con
 * al menos `fullRow` de hielo (1: no hay casquetes).
 */
export function capLatitude(map: SurfaceMap, isCap: (b: number) => boolean, fullRow: number): number {
  let lat = 1;
  for (let j = 0; j < map.rows; j++) {
    let ice = 0;
    for (let i = 0; i < map.cols; i++) if (isCap(map.biome[j * map.cols + i]!)) ice++;
    if (ice >= fullRow * map.cols) lat = Math.min(lat, latitude(j, map.rows));
  }
  return lat;
}

function applyClimate(
  map: SurfaceMap,
  input: SurfaceInput,
  c: SurfaceClimate,
  s: SurfaceRules,
  biomes: readonly BiomeDef[],
  data: ClimateSurfaceData,
): void {
  const n = map.rel.length;
  const edits = input.edits ?? {};
  const landCap = biomeIndex(data.caps.land, biomes);
  const seaCap = biomeIndex(data.caps.sea, biomes);
  const isCap = (b: number) => b === landCap || b === seaCap;
  const free = (k: number) => edits[k] === undefined;
  const latOf = (k: number) => latitude(Math.floor(k / map.cols), map.rows);
  // Lo alto es más frío: el casquete baja antes por las montañas.
  const capLat = (k: number) => latOf(k) + Math.max(0, map.rel[k]!) * data.caps.altitudeLat;
  const grow = new Int16Array(n).fill(-1);

  /** El bioma natural de la casilla sin los de `skip` (el hielo que se va, la tundra deshelada). */
  const rePick = (k: number, skip: ReadonlySet<number>): number => {
    const rel = map.rel[k]!;
    const facts = {
      sea: rel < 0,
      rel,
      tempK: tileTemp(input.tempK, latOf(k), rel, s),
      type: map.type,
      water: map.water,
    };
    for (let i = 0; i < biomes.length; i++) {
      const b = biomes[i]!;
      if (!skip.has(i) && b.natural !== false && biomeFits(b, facts)) return i;
    }
    return map.biome[k]!;
  };
  const capSet = new Set([landCap, seaCap].filter((b) => b >= 0));

  // Casquetes: su borde se mueve hacia el ecuador (crecen) o hacia el polo (menguan).
  const from = capLatitude(map, isCap, data.caps.fullRow);
  const edge = Math.max(0, Math.min(1, 1 - (1 - from) * c.caps));
  const onCap = new Uint8Array(n);
  if (c.caps !== 1) {
    for (let k = 0; k < n; k++) {
      if (!free(k)) continue;
      // Sin casquetes (caps 0) no queda hielo ni en las cumbres polares.
      const cold = c.caps > 0 && capLat(k) >= edge;
      if (c.caps < 1 && isCap(map.biome[k]!) && !cold) map.biome[k] = rePick(k, capSet);
      else if (c.caps > 1 && cold && from < 1 && !isCap(map.biome[k]!)) {
        const ice = map.rel[k]! < 0 ? seaCap : landCap;
        if (ice >= 0) map.biome[k] = ice;
      }
    }
  }
  if (c.caps > 0) {
    for (let k = 0; k < n; k++) if (isCap(map.biome[k]!) && capLat(k) >= edge) onCap[k] = 1;
  }

  // Biomas por franja, en el orden de los umbrales (a +3 ya pasaron los de +1 y +2).
  if (c.shifts.length > 0) map.grow = grow;
  for (const f of c.shifts) {
    const fromIdx = f.from === '*' ? -1 : biomeIndex(f.from, biomes);
    const toIdx = biomeIndex(f.to, biomes);
    if (toIdx < 0 || (f.from !== '*' && fromIdx < 0)) continue;
    const toGrows = !!biomes[toIdx]!.grows;
    const fromGrows = fromIdx >= 0 && !!biomes[fromIdx]!.grows;
    for (let k = 0; k < n; k++) {
      if (map.rel[k]! < 0 || !free(k) || onCap[k]) continue;
      const lat = latOf(k);
      if (lat < f.lat[0] || lat > f.lat[1]) continue;
      if (fromIdx < 0) {
        // «Solo tundra»: toda la tierra.
        map.biome[k] = toIdx;
        grow[k] = -1;
      } else if (fromGrows) {
        // Pasto o bosque: lo que crecería ahí (la vida lo trae) cambia.
        if (!isFertile(map, k, biomes) || growthBiome(map, k, s, biomes) !== fromIdx) continue;
        if (toGrows) grow[k] = toIdx;
        else {
          map.biome[k] = toIdx;
          grow[k] = -1;
        }
      } else if (map.biome[k] === fromIdx) {
        if (toGrows) {
          // La tundra deshelada queda como suelo en el que crece `to`.
          map.biome[k] = rePick(k, new Set([fromIdx, ...capSet]));
          grow[k] = toIdx;
        } else map.biome[k] = toIdx;
      }
    }
  }
}
