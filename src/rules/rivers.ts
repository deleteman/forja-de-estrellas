// Ríos (opcional de la fase 5): nacen en algunas montañas (elegidas con semilla) y bajan por la
// casilla vecina más baja hasta el mar o hasta otro río. En una hondonada sin salida siguen por la
// vecina más baja que aún no han pisado; si no llegan al mar en `maxLength` casillas, ese río no
// se queda. Siempre los mismos para el mismo mapa; cambian si se cambia el relieve. Puro: nada se
// guarda.
import type { SurfaceRules } from './config';
import { hashSeed } from './names';
import { neighbors, tileDistance, type SurfaceMap } from './surface';

/** Las casillas de río (1) y cada río, de la fuente a la desembocadura. */
export interface Rivers {
  tiles: Uint8Array;
  paths: number[][];
}

/** Valor fijo entre 0 y 1 para cada casilla (sin mover el azar del mundo). */
function rank(seed: number, planetId: number, k: number): number {
  return (hashSeed(seed, planetId, k, 0x51ce) >>> 0) / 4294967296;
}

export function rivers(map: SurfaceMap, seed: number, planetId: number, s: SurfaceRules): Rivers {
  const n = map.cols * map.rows;
  const tiles = new Uint8Array(n);
  const paths: number[][] = [];
  if (map.banded || map.seaCount === 0 || map.seaCount >= n) return { tiles, paths };
  const R = s.rivers;
  const isSea = (k: number) => map.rel[k]! < 0;
  // Fuentes: montañas en un orden al azar con semilla, separadas entre sí.
  const ranked: Array<[number, number]> = [];
  for (let k = 0; k < n; k++) {
    if (map.rel[k]! >= s.levels.mountainFrom) ranked.push([rank(seed, planetId, k), k]);
  }
  const peaks = ranked.sort((a, b) => a[0] - b[0]).map(([, k]) => k);
  const sources: number[] = [];
  for (const k of peaks) {
    if (sources.length >= R.count) break;
    if (sources.every((o) => tileDistance(o, k, map.cols) >= R.spacing)) sources.push(k);
  }
  for (const source of sources) {
    const path = [source];
    const seen = new Set(path);
    let k = source;
    let ends = false;
    while (path.length < R.maxLength) {
      const around = neighbors(k, map.cols, map.rows);
      if (around.some(isSea) || around.some((nb) => tiles[nb])) {
        ends = true;
        break;
      }
      // La vecina más baja; en una hondonada, la más baja que aún no ha pisado.
      let next = -1;
      for (const nb of around) {
        if (seen.has(nb)) continue;
        if (next < 0 || map.rel[nb]! < map.rel[next]!) next = nb;
      }
      if (next < 0) break;
      path.push(next);
      seen.add(next);
      k = next;
    }
    if (!ends) continue;
    for (const t of path) tiles[t] = 1;
    paths.push(path);
  }
  return { tiles, paths };
}

/** ¿Está la casilla en un río o justo al lado? */
export function byRiver(r: Rivers, k: number, cols: number, rows: number): boolean {
  return !!r.tiles[k] || neighbors(k, cols, rows).some((nb) => r.tiles[nb]);
}
