// La superficie vista desde la simulación (fase 5): de un planeta y su estrella saca lo que la
// generación pura (rules/surface.ts) necesita. La superficie no es un mundo aparte: se deriva del
// planeta (tipo, barra de agua, temperatura) más lo que el jugador pintó (planet.surface).
import type { Rules } from '../rules/config';
import { hasAbility } from '../rules/civs';
import { lifeYears, stageIndex } from '../rules/life';
import { generateSurface, type SurfaceInput, type SurfaceMap } from '../rules/surface';
import { citiesFor, type LifeLayerInput } from '../rules/surfaceLife';
import type { Body } from './bodies';
import { findCiv, stageDuration } from './civ';
import { planetClimate, type Planet } from './planets';
import type { World } from './state';

/**
 * Lo que decide el mapa de un planeta. La temperatura va en kelvin enteros, para que un cambio
 * invisible no obligue a rehacer el mapa; el agua, en millonésimas: lo justo para que una sola
 * casilla hundida a mano cuadre con la barra de agua.
 */
export function surfaceInputOf(world: World, rules: Rules, p: Planet, host: Body): SurfaceInput {
  const { tempK } = planetClimate(p, host, rules);
  return {
    seed: world.mapSeed,
    planetId: p.id,
    type: p.type,
    cls: p.cls,
    tempK: Math.round(Number.isFinite(tempK) ? tempK : 0),
    water: Math.round(p.bars.water * 1e6) / 1e6,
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

/** Tiempo en pasos de life.checkYears: la vida se ve crecer a saltos, como se comprueba. */
function checked(years: number, rules: Rules): number {
  const step = Math.max(1, rules.life.checkYears);
  return Math.floor(Math.max(0, years) / step) * step;
}

/**
 * Cuánta vida se ve en la superficie: los microbios cubren el mar en microbesFullMy desde que
 * empezó la vida; la vida compleja (la etapa 1, la siguiente a los microbios) cubre la tierra
 * fértil en complexFullMy desde que llegó; y cada pueblo tiene las ciudades de su etapa. Las
 * colonias no traen vida propia, solo ciudades.
 */
export function surfaceLifeInput(world: World, rules: Rules, p: Planet): LifeLayerInput {
  const base = { seed: world.mapSeed, planetId: p.id, microbes: 0, complex: 0, peoples: [] };
  const life = p.life;
  if (!life) return base;
  const L = rules.surface.life;
  const main = findCiv(world, life.civId);
  const stage = main?.stage ?? life.stage;
  const native = life.origin !== 'colony';
  const microbes = native
    ? checked(world.year - life.since, rules) / lifeYears(L.microbesFullMy, rules)
    : 0;
  let complex = 0;
  if (native && stage > 1) complex = 1;
  else if (native && stage === 1) {
    complex =
      checked(main?.stageYears ?? life.stageYears, rules) / lifeYears(L.complexFullMy, rules);
  }
  const civFrom = stageIndex(rules.life.civFrom, rules);
  const list =
    life.peoples ??
    (life.civId !== null ? [{ civId: life.civId, tile: null, since: life.since }] : []);
  const peoples = list.flatMap((pp) => {
    const civ = findCiv(world, pp.civId);
    if (!civ) return [];
    const duration = stageDuration(civ, rules);
    const progress = Number.isFinite(duration) ? checked(civ.stageYears, rules) / duration : 1;
    return [
      {
        civId: civ.id,
        tile: pp.tile,
        cities: citiesFor(civ.stage - civFrom, progress, rules.surface),
        domed: hasAbility(civ.stage, 'surviveClimate', rules),
      },
    ];
  });
  return {
    ...base,
    ...(life.tile !== undefined ? { origin: life.tile } : {}),
    microbes: Math.min(1, Number.isFinite(microbes) ? microbes : 0),
    complex: Math.min(1, Number.isFinite(complex) ? complex : 0),
    peoples,
  };
}

/** Clave de la capa de vida: cambia cuando cambia algo que se ve. */
export function lifeKey(input: LifeLayerInput, map: Pick<SurfaceMap, 'seaCount' | 'rel'>): string {
  const land = map.rel.length - map.seaCount;
  return [
    Math.round(input.microbes * map.seaCount),
    Math.round(input.complex * land),
    `o${input.origin ?? '-'}`,
    ...input.peoples.map(
      (pp) => `${pp.civId}@${pp.tile ?? '-'}x${pp.cities}${pp.domed ? 'd' : ''}`,
    ),
  ].join('|');
}
