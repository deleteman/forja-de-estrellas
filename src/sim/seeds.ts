// La nube recuerda lo que el jugador siembra. El gas solo sigue 8 grupos de elementos, así que
// cada casilla sembrada apunta aparte los elementos concretos (`world.seeds`). La estrella que
// nace de ese gas, lo traga o lo recibe con Comprimir se los queda (`body.seeded`), y los
// planetas que forme los tienen seguro. Al morir, la estrella los devuelve a la nube con su gas:
// pasan a la generación siguiente. Nada aquí dibuja.
import type { Body } from './bodies';
import { densityAt, forEachInCircle } from './gas';
import type { World } from './state';

/** Une dos listas de números atómicos, ordenadas y sin repetir. */
export function mergeSeeds(a: readonly number[] = [], b: readonly number[] = []): number[] {
  return [...new Set([...a, ...b])].sort((x, y) => x - y);
}

/** Apunta los elementos `zs` en las casillas del círculo. */
export function markSeeds(
  world: World,
  zs: readonly number[],
  x: number,
  y: number,
  radius: number,
): void {
  if (zs.length === 0) return;
  forEachInCircle(world.gas, x, y, radius, (i) => {
    world.seeds[i] = mergeSeeds(world.seeds[i], zs);
  });
}

/**
 * Los elementos sembrados en el gas del círculo. Una casilla que se ha quedado sin gas olvida
 * lo que tenía (se lo llevó una estrella, se borró o se dispersó).
 */
export function seedsIn(world: World, x: number, y: number, radius: number): number[] {
  let out: number[] = [];
  forEachInCircle(world.gas, x, y, radius, (i) => {
    const zs = world.seeds[i];
    if (!zs) return;
    if (densityAt(world.gas, i) <= 0) {
      delete world.seeds[i];
      return;
    }
    out = mergeSeeds(out, zs);
  });
  return out;
}

/** La estrella se queda con lo sembrado del gas que recoge alrededor de (x, y). */
export function absorbSeeds(world: World, body: Body, x: number, y: number, radius: number): void {
  const zs = seedsIn(world, x, y, radius);
  if (zs.length > 0) body.seeded = mergeSeeds(body.seeded, zs);
}

/** Lo sembrado que una estrella lleva y ya existe en este universo (para sus planetas). */
export function seededElements(world: World, body: Body): number[] {
  return (body.seeded ?? []).filter((z) => world.discovered[z]);
}
