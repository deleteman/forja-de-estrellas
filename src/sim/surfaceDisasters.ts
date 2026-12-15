// Desastres de superficie (fase 5, sección 7 del GDD): se sueltan con un toque en la vista de
// superficie. Meteorito (cráter que borra bosques y ciudades), Plaga regional (vacía las ciudades
// de una zona por un tiempo) y Sequía (el bosque y el pasto se vuelven desierto). Si una
// civilización pierde al menos `cityLossForStageDown` de sus ciudades del planeta, baja una etapa.
// Las ciudades no se guardan (salen del tiempo): lo que deja el desastre son ediciones del mapa
// (planet.surface) o zonas vacías (planet.blights). Fogonazo (fase 11, hito 6): la estrella del
// planeta lanza su fogonazo de verdad (el evento `flare` de sim/life.ts) y lo que pasa a la vida, a
// la gente y al cielo sale de quien escucha ese evento. Cada desastre es una entrada de
// SURFACE_DISASTERS: añadir uno no toca nada más. Nada aquí dibuja.
import type { Rules } from '../rules/config';
import { SURFACE, brushTiles, tileLevel, type SurfaceMap } from '../rules/surface';
import { lifeLayer, type City } from '../rules/surfaceLife';
import { findCiv, planetCivIds, regressCiv } from './civ';
import { nextRandom } from './rng';
import { CRATER } from './nuclear';
import { planetName, rememberPlanet, type Planet, type PlanetHistory } from './planets';
import { emit, findBody, type World } from './state';
import { displayName, type Body } from './bodies';
import { planetSurface, surfaceLifeInput } from './surface';

/** Lo que tiene a mano un desastre al caer. */
export interface DisasterContext {
  world: World;
  rules: Rules;
  planet: Planet;
  /** Su estrella. */
  host: Body;
  map: SurfaceMap;
  /** Casilla tocada y las que alcanza (dentro de su radio). */
  center: number;
  area: number[];
  /** Las ciudades que se veían antes de caer. */
  cities: City[];
  /** El azar del desastre (el del mundo si lo suelta el dios; uno propio si pasa solo). */
  random(): number;
}

/** Lo que dejó: casillas cambiadas, ciudades perdidas y si la vida compleja se extinguió. */
export interface DisasterOutcome {
  tiles: number;
  citiesLost: number;
  extinction?: boolean;
}

export interface SurfaceDisaster {
  /** Radio en casillas (de rules.json). */
  radius(rules: Rules): number;
  /** Hace su efecto sobre el planeta (sin el retroceso de etapa, que es común). */
  strike(ctx: DisasterContext): DisasterOutcome;
  /** La entrada de la historia del planeta. */
  history(o: DisasterOutcome): Pick<PlanetHistory, 'kind' | 'value' | 'cause'>;
  /** Tipo de evento del diario. */
  event: string;
  /** Alcanza al planeta entero (sin radio): la zona es solo la casilla tocada. */
  wholePlanet?: boolean;
  /** Campos del evento que cambian o se añaden a los de siempre. */
  eventFields?(ctx: DisasterContext): Record<string, unknown>;
}

/** Ciudades dentro de la zona. */
function citiesIn(ctx: DisasterContext): City[] {
  const area = new Set(ctx.area);
  return ctx.cities.filter((c) => area.has(c.tile));
}

/** Pone `code` en las casillas de la zona que cumplen `ok`. Devuelve cuántas cambiaron. */
function editArea(ctx: DisasterContext, code: string, ok: (k: number) => boolean): number {
  const edits = { ...(ctx.planet.surface ?? {}) };
  let changed = 0;
  for (const k of ctx.area) {
    if (!ok(k) || edits[k] === code) continue;
    edits[k] = code;
    changed++;
  }
  if (changed > 0) ctx.planet.surface = edits;
  return changed;
}

const isLand = (map: SurfaceMap, k: number) => !map.banded && map.rel[k]! >= 0;

export const SURFACE_DISASTERS: Record<string, SurfaceDisaster> = {
  meteor: {
    radius: (rules) => rules.surface.disasters.meteor.radius,
    event: 'meteor_impact',
    strike(ctx) {
      const lost = citiesIn(ctx).length;
      const tiles = editArea(ctx, CRATER, (k) => isLand(ctx.map, k));
      // Deja hondonada: las montañas de la zona quedan en llano.
      const relief = { ...(ctx.planet.relief ?? {}) };
      let flattened = 0;
      for (const k of ctx.area) {
        if (isLand(ctx.map, k) && tileLevel(ctx.map.rel[k]!, ctx.rules.surface) === 'mountain') {
          relief[k] = 'plain';
          flattened++;
        }
      }
      if (flattened > 0) ctx.planet.relief = relief;
      // Sin civilización, la vida compleja puede no sobrevivir al invierno del impacto.
      const life = ctx.planet.life;
      let extinction = false;
      if (life && life.stage === 1 && planetCivIds(ctx.planet).length === 0) {
        const chance = ctx.rules.surface.disasters.meteor.extinctionChance;
        if (ctx.random() < chance) {
          life.stage = 0;
          life.stageYears = 0;
          extinction = true;
        }
      }
      return { tiles, citiesLost: lost, extinction };
    },
    history: (o) => ({
      kind: 'meteor',
      value: o.citiesLost,
      ...(o.extinction ? { cause: 'extinction' } : {}),
    }),
  },
  plague: {
    radius: (rules) => rules.surface.disasters.plague.radius,
    event: 'surface_plague',
    strike(ctx) {
      const { world, rules, planet } = ctx;
      const center = ctx.center;
      const radius = rules.surface.disasters.plague.radius;
      const until = world.year + rules.surface.disasters.plague.my * 1e6;
      const alive = (planet.blights ?? []).filter((b) => world.year < b.until);
      planet.blights = [...alive, { tile: center, radius, until }];
      return { tiles: ctx.area.length, citiesLost: citiesIn(ctx).length };
    },
    history: (o) => ({ kind: 'blight', value: o.citiesLost }),
  },
  drought: {
    radius: (rules) => rules.surface.disasters.drought.radius,
    event: 'drought',
    strike(ctx) {
      const layer = lifeLayer(
        ctx.map,
        surfaceLifeInput(ctx.world, ctx.rules, ctx.planet),
        ctx.rules.surface,
      );
      // Lo verde (el pasto y el bosque, crecidos o pintados) se seca; lo demás se queda.
      const green = (k: number) =>
        isLand(ctx.map, k) && (layer.growth[k]! >= 0 || !!SURFACE.biomes[ctx.map.biome[k]!]?.grows);
      const tiles = editArea(ctx, 'desert', green);
      return { tiles, citiesLost: 0 };
    },
    history: (o) => ({ kind: 'drought', value: o.tiles }),
  },
  flare: {
    radius: () => 0,
    wholePlanet: true,
    event: 'flare',
    // No toca el mapa: el daño lo hace la catástrofe `flare` al leer el evento.
    strike: () => ({ tiles: 0, citiesLost: 0 }),
    history: () => ({ kind: 'flare' }),
    // El evento es el de la estrella (id = la estrella), con alcance hasta este planeta.
    eventFields: (ctx) => ({
      id: ctx.host.id,
      planetId: ctx.planet.id,
      radiusAU: Math.max(ctx.rules.stars.flare.radiusAU, ctx.planet.distance),
      name: displayName(ctx.host),
      god: true,
    }),
  },
};

/** Lo que pasó al soltar un desastre. */
export interface StrikeResult extends DisasterOutcome {
  /** Civilizaciones que bajaron una etapa. */
  regressed: string[];
}

const NOTHING: StrikeResult = { tiles: 0, citiesLost: 0, regressed: [] };

/** Cuando el desastre no lo suelta el dios (impactos de cinturón): otro evento y su azar. */
export interface StrikeOptions {
  /** Tipo de evento del diario en vez del del desastre. */
  event?: string;
  /** Se apunta en `from` de la historia (`belt`). */
  from?: string;
  /** Campos de más en el evento. */
  extra?: Record<string, unknown>;
  random?: () => number;
}

/** Suelta el desastre `id` con centro en la casilla `center` del planeta. */
export function strikeSurface(
  world: World,
  rules: Rules,
  planet: Planet,
  id: string,
  center: number,
  opts: StrikeOptions = {},
): StrikeResult {
  const disaster = SURFACE_DISASTERS[id];
  const host = findBody(world, planet.hostId);
  if (!disaster || !host || planet.cls === 'giant') return NOTHING;
  const map = planetSurface(world, rules, planet, host);
  if (map.banded || !(center >= 0 && center < map.rel.length)) return NOTHING;
  const area = disaster.wholePlanet
    ? [center]
    : brushTiles(center, disaster.radius(rules), map.cols, map.rows);
  const cities = lifeLayer(map, surfaceLifeInput(world, rules, planet), rules.surface).cities;
  const random = opts.random ?? (() => nextRandom(world.rng));
  const ctx: DisasterContext = { world, rules, planet, host, map, center, area, cities, random };
  const lostByCiv = new Map<number, number>();
  for (const c of citiesIn(ctx)) lostByCiv.set(c.civId, (lostByCiv.get(c.civId) ?? 0) + 1);
  const outcome = disaster.strike(ctx);
  planet.stableYears = 0;
  rememberPlanet(planet, {
    year: world.year,
    ...disaster.history(outcome),
    ...(opts.from && { from: opts.from }),
    tile: center,
  });
  emit(world, {
    ...opts.extra,
    type: opts.event ?? disaster.event,
    id: planet.id,
    hostId: planet.hostId,
    tile: center,
    tiles: outcome.tiles,
    cities: outcome.citiesLost,
    extinction: outcome.extinction ?? false,
    planet: planetName(planet),
    x: host.x,
    y: host.y,
    ...disaster.eventFields?.(ctx),
  });
  return { ...outcome, regressed: regressLosers(world, rules, cities, lostByCiv, id) };
}

/** Las civilizaciones que perdieron bastantes ciudades del planeta bajan una etapa. */
export function regressLosers(
  world: World,
  rules: Rules,
  cities: readonly City[],
  lostByCiv: ReadonlyMap<number, number>,
  cause: string,
): string[] {
  const out: string[] = [];
  const share = rules.surface.disasters.cityLossForStageDown;
  for (const [civId, lost] of lostByCiv) {
    const total = cities.filter((c) => c.civId === civId).length;
    const civ = findCiv(world, civId);
    if (!civ || total === 0 || lost / total < share) continue;
    if (regressCiv(world, rules, civ, cause)) out.push(civ.name);
  }
  return out;
}

/** Radio del desastre (para el contorno en la vista), o null si no es un desastre. */
export function disasterRadius(id: string, rules: Rules): number | null {
  return SURFACE_DISASTERS[id]?.radius(rules) ?? null;
}
