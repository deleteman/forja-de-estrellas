// La superficie vista desde la simulación (fase 5): de un planeta y su estrella saca lo que la
// generación pura (rules/surface.ts) necesita. La superficie no es un mundo aparte: se deriva del
// planeta (tipo, barra de agua, temperatura) más lo que el jugador pintó (planet.surface).
import type { Rules } from '../rules/config';
import { hasAbility } from '../rules/civs';
import { survivorShare } from '../rules/exodus';
import { lifeYears, stageIndex } from '../rules/life';
import { moonSurfaceSize } from '../rules/moonSurfaces/registry';
import { isStyledMoon, type SurfaceInput, type SurfaceMap } from '../rules/surface';
import { surfaceClimateKey, surfaceClimateOf, surfaceWithClimate } from '../rules/surfaceClimate';
import { citiesFor, type LifeLayerInput } from '../rules/surfaceLife';
import type { Body } from './bodies';
import { findCiv, stageDuration, type Civ } from './civ';
import { planetClimate, type Blight, type Planet } from './planets';
import type { World } from './state';

/**
 * Lo que decide el mapa de un planeta. La temperatura va en kelvin enteros, para que un cambio
 * invisible no obligue a rehacer el mapa; el agua, en millonésimas: lo justo para que una sola
 * casilla hundida a mano cuadre con la barra de agua. El clima entra por su último umbral
 * (`climateLevel`; `level` deja pedir el mapa con otro, para comparar antes y después).
 */
export function surfaceInputOf(
  world: World,
  rules: Rules,
  p: Planet,
  host: Body,
  level = p.climateLevel ?? 0,
): SurfaceInput {
  const { tempK } = planetClimate(p, host, rules);
  // Una luna seca no tiene clima que mueva mar ni casquetes.
  const climate = p.cls === 'giant' || isStyledMoon(p.type) ? undefined : surfaceClimateOf(level);
  return {
    seed: world.mapSeed,
    planetId: p.id,
    type: p.type,
    cls: p.cls,
    tempK: Math.round(Number.isFinite(tempK) ? tempK : 0),
    water: Math.round(p.bars.water * 1e6) / 1e6,
    edits: p.surface,
    ...(p.relief ? { relief: p.relief } : {}),
    ...(climate ? { climate } : {}),
    ...(p.moon ? moonSurfaceSize() : {}),
  };
}

/** Huella de las ediciones (cada pincelada crea un objeto nuevo: se calcula una vez por objeto). */
const editHashes = new WeakMap<object, [number, number]>();

function editsHash(edits: Record<string, string> | undefined): [number, number] {
  if (!edits) return [0, 0];
  const known = editHashes.get(edits);
  if (known) return known;
  const entries = Object.entries(edits);
  let hash = 0;
  for (const [k, v] of entries) {
    for (const ch of `${k}=${v};`) hash = (Math.imul(hash, 31) + ch.charCodeAt(0)) | 0;
  }
  const out: [number, number] = [entries.length, hash];
  editHashes.set(edits, out);
  return out;
}

/** Una clave que cambia cuando cambia algo de lo que sale el mapa. */
export function surfaceKey(input: SurfaceInput): string {
  const [count, editHash] = editsHash(input.edits);
  const [reliefCount, reliefHash] = editsHash(input.relief);
  return [
    input.seed,
    input.planetId,
    input.type,
    input.cls,
    input.tempK,
    input.water,
    `${input.cols ?? ''}x${input.rows ?? ''}`,
    count,
    editHash,
    reliefCount,
    reliefHash,
    surfaceClimateKey(input.climate),
  ].join('|');
}

/** El mapa de la superficie del planeta tal como está ahora (o con el clima del umbral `level`). */
export function planetSurface(
  world: World,
  rules: Rules,
  p: Planet,
  host: Body,
  level?: number,
): SurfaceMap {
  return surfaceWithClimate(surfaceInputOf(world, rules, p, host, level), rules.surface);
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
  // Bajo el hielo, la vida no se ve en el suelo: brilla por las grietas (render/moonGlow.ts).
  const microbes = native && !isStyledMoon(p.type)
    ? checked(world.year - life.since, rules) / lifeYears(L.microbesFullMy, rules)
    : 0;
  let complex = 0;
  if (native && stage > 1) complex = 1;
  else if (native && stage === 1) {
    complex =
      checked(main?.stageYears ?? life.stageYears, rules) / lifeYears(L.complexFullMy, rules);
  }
  // Tras una supernova o un rayo gamma no queda planta en pie hasta que pasa.
  if (scorched(world, p)) complex = 0;
  const civFrom = stageIndex(rules.life.civFrom, rules);
  // Si llegaron huyendo, hay menos gente (menos ciudades) hasta que se recuperan.
  const s = life.survivors;
  const share = s ? survivorShare(s.share, world.year - s.year, rules) : 1;
  const list =
    life.peoples ??
    (life.civId !== null ? [{ civId: life.civId, tile: null, since: life.since }] : []);
  const peoples = list.flatMap((pp) => {
    const civ = findCiv(world, pp.civId);
    if (!civ) return [];
    const progress = civProgress(civ, rules);
    const cities = citiesFor(civ.stage - civFrom, progress, rules.surface);
    return [
      {
        civId: civ.id,
        tile: pp.tile,
        cities: Math.max(1, Math.round(cities * share)),
        domed: hasAbility(civ.stage, 'surviveClimate', rules),
      },
    ];
  });
  const blocked = activeBlights(world, p);
  return {
    ...base,
    ...(life.tile !== undefined ? { origin: life.tile } : {}),
    ...(blocked.length > 0 ? { blocked } : {}),
    microbes: visualStep(microbes, L.visualSteps),
    complex: visualStep(complex, L.visualSteps),
    peoples,
  };
}

/** ¿Está la superficie arrasada (marrón, sin plantas) por una supernova o un rayo gamma? */
export function scorched(world: World, p: Planet): boolean {
  return p.scorchedUntil !== undefined && world.year < p.scorchedUntil;
}

/** Las zonas vaciadas por una plaga que aún duran. */
export function activeBlights(world: World, p: Planet): Blight[] {
  return (p.blights ?? []).filter((b) => world.year < b.until);
}

/** Lo que lleva la civilización de su etapa (0..1, a saltos de checkYears; 1 si no acaba). */
export function civProgress(civ: Civ, rules: Rules): number {
  const duration = stageDuration(civ, rules);
  return Number.isFinite(duration) ? checked(civ.stageYears, rules) / duration : 1;
}

/**
 * Una fracción de 0 a 1 redondeada hacia abajo a `steps` saltos: la vida se ve crecer a saltos y
 * la escena no se rehace en cada comprobación. Lo que empieza ya se ve (el primer salto).
 */
export function visualStep(f: number, steps: number): number {
  if (!Number.isFinite(f) || f <= 0) return 0;
  if (f >= 1) return 1;
  const n = Math.max(1, Math.floor(steps));
  return Math.max(1, Math.floor(f * n)) / n;
}

/** Clave de la capa de vida: cambia cuando cambia algo que se ve. */
export function lifeKey(input: LifeLayerInput, map: Pick<SurfaceMap, 'seaCount' | 'rel'>): string {
  const land = map.rel.length - map.seaCount;
  return [
    Math.round(input.microbes * map.seaCount),
    Math.round(input.complex * land),
    `o${input.origin ?? '-'}`,
    `b${(input.blocked ?? []).map((z) => z.tile).join(',')}`,
    ...input.peoples.map(
      (pp) => `${pp.civId}@${pp.tile ?? '-'}x${pp.cities}${pp.domed ? 'd' : ''}`,
    ),
  ].join('|');
}
