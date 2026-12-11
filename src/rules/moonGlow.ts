// Las grietas que brillan en la superficie de una luna con vida bajo el hielo (anexo 1 § 2). Puro:
// sale del mapa (lo abierto a mano está bajo el «mar») y de si la luna tiene aire. Sin aire, el
// agua abierta hierve en el vacío y la vida de las grietas a `deadReach` casillas muere: esas no
// brillan. Nada se guarda (derivar antes que guardar).
import { MOONS } from './moons';
import { biomeIndex, neighbors, type SurfaceMap } from './surface';

const CRACK = biomeIndex('ice_crack');

/** ¿Tiene aire bastante para que la vida aguante con el hielo abierto? (barra de gases) */
export function hasAir(gases: number): boolean {
  return gases >= MOONS.surface.airGases;
}

/** Casillas a `reach` pasos (o menos) del agua abierta. */
export function nearOpenWater(map: SurfaceMap, reach: number): Uint8Array {
  const n = map.rel.length;
  const near = new Uint8Array(n);
  let front: number[] = [];
  for (let k = 0; k < n; k++) {
    if (map.rel[k]! < 0) {
      near[k] = 1;
      front.push(k);
    }
  }
  for (let step = 0; step < reach && front.length > 0; step++) {
    const next: number[] = [];
    for (const k of front) {
      for (const v of neighbors(k, map.cols, map.rows)) {
        if (near[v]) continue;
        near[v] = 1;
        next.push(v);
      }
    }
    front = next;
  }
  return near;
}

/** Las grietas con vida que brilla: todas, menos las de junto al agua abierta si no hay aire. */
export function liveCracks(
  map: SurfaceMap,
  air: boolean,
  reach = MOONS.surface.deadReach,
): number[] {
  const dead = air ? null : nearOpenWater(map, reach);
  const out: number[] = [];
  for (let k = 0; k < map.biome.length; k++) {
    if (map.biome[k] === CRACK && map.rel[k]! >= 0 && !dead?.[k]) out.push(k);
  }
  return out;
}
