// La superficie vista desde la simulación (fase 5): de un planeta y su estrella saca lo que la
// generación pura (rules/surface.ts) necesita. La superficie no es un mundo aparte: se deriva del
// planeta (tipo, barra de agua, temperatura) más lo que el jugador pintó (planet.surface).
import type { Rules } from '../rules/config';
import { generateSurface, type SurfaceInput, type SurfaceMap } from '../rules/surface';
import type { Body } from './bodies';
import { planetClimate, type Planet } from './planets';
import type { World } from './state';

/**
 * Lo que decide el mapa de un planeta. La temperatura va en kelvin enteros y el agua en
 * diezmilésimas, para que un cambio invisible no obligue a rehacer el mapa.
 */
export function surfaceInputOf(world: World, rules: Rules, p: Planet, host: Body): SurfaceInput {
  const { tempK } = planetClimate(p, host, rules);
  return {
    seed: world.mapSeed,
    planetId: p.id,
    type: p.type,
    cls: p.cls,
    tempK: Math.round(Number.isFinite(tempK) ? tempK : 0),
    water: Math.round(p.bars.water * 1e4) / 1e4,
    edits: p.surface,
  };
}

/** Una clave que cambia cuando cambia algo de lo que sale el mapa. */
export function surfaceKey(input: SurfaceInput): string {
  const edits = input.edits ? Object.entries(input.edits) : [];
  let editHash = 0;
  for (const [k, v] of edits) {
    for (const ch of `${k}=${v};`) editHash = (Math.imul(editHash, 31) + ch.charCodeAt(0)) | 0;
  }
  return [
    input.seed,
    input.planetId,
    input.type,
    input.cls,
    input.tempK,
    input.water,
    edits.length,
    editHash,
  ].join('|');
}

/** El mapa de la superficie del planeta tal como está ahora. */
export function planetSurface(world: World, rules: Rules, p: Planet, host: Body): SurfaceMap {
  return generateSurface(surfaceInputOf(world, rules, p, host), rules.surface);
}
