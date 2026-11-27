// El mar que mueve el clima (fase 9, anexo 1 § 3). Cuando un umbral cambia el nivel del mar se
// apunta en la historia (`sea_level`) y en el diario (`sea_level_changed`); si sube, las ciudades
// que quedan bajo el agua se hunden (ruinas en `planet.sunken`) y, cuando el umbral trae
// `coastLost`, se pierden también las de la nueva orilla (`city_flooded`, historia `flooded`). La
// civilización que pierde `cityLossForStageDown` de sus ciudades baja una etapa, como con los
// desastres de superficie. Las ciudades no se guardan: se comparan las del mapa de antes con el
// mapa de después. Nada aquí dibuja.
import { CLIMATE, climateEffects, type ClimateData } from '../rules/climate';
import type { Rules } from '../rules/config';
import { neighbors, type SurfaceMap } from '../rules/surface';
import { lifeLayer, type City } from '../rules/surfaceLife';
import type { Body } from './bodies';
import { planetCivIds } from './civ';
import { planetName, rememberPlanet, type Planet } from './planets';
import { emit, type World } from './state';
import { planetSurface, surfaceLifeInput } from './surface';
import { regressLosers } from './surfaceDisasters';

/** Lo que pasó en la costa al cambiar de umbral. */
export interface CoastChange {
  /** Niveles de relieve que está el mar por encima de lo normal, antes y después. */
  seaBefore: number;
  seaAfter: number;
  /** Ciudades perdidas (hundidas más las de la orilla, si el umbral las quita). */
  lost: City[];
  /** Casillas de las ciudades que quedaron bajo el agua. */
  sunken: number[];
  /** Civilizaciones que bajaron una etapa. */
  regressed: string[];
}

const seaAt = (sea: SurfaceMap, k: number) => sea.rel[k]! < 0;

/** ¿Toca la casilla el mar? */
function onShore(map: SurfaceMap, k: number): boolean {
  return neighbors(k, map.cols, map.rows).some((nb) => seaAt(map, nb));
}

/**
 * Aplica a la costa el paso del umbral `before` al `after` (los `climateLevel`). Devuelve null si
 * el mar ni la costa cambian o el planeta no tiene superficie.
 */
export function shiftCoasts(
  world: World,
  rules: Rules,
  p: Planet,
  host: Body,
  before: number,
  after: number,
  data: ClimateData = CLIMATE,
): CoastChange | null {
  if (p.cls === 'giant') return null;
  const a = climateEffects(before, data);
  const b = climateEffects(after, data);
  const coastNow = b.coastLost && !a.coastLost;
  if (a.sea === b.sea && !coastNow) return null;
  if (a.sea !== b.sea) {
    rememberPlanet(p, {
      year: world.year,
      kind: 'sea_level',
      value: b.sea,
      from: b.sea > a.sea ? 'up' : 'down',
    });
    emit(world, {
      type: 'sea_level_changed',
      id: p.id,
      hostId: p.hostId,
      levels: b.sea,
      delta: b.sea - a.sea,
      planet: planetName(p),
      x: host.x,
      y: host.y,
    });
  }
  const out: CoastChange = { seaBefore: a.sea, seaAfter: b.sea, lost: [], sunken: [], regressed: [] };
  if ((b.sea <= a.sea && !coastNow) || planetCivIds(p).length === 0) return out;

  const old = planetSurface(world, rules, p, host, before);
  const cities = lifeLayer(old, surfaceLifeInput(world, rules, p), rules.surface).cities;
  const next = planetSurface(world, rules, p, host, after);
  for (const c of cities) {
    if (seaAt(next, c.tile)) {
      out.lost.push(c);
      out.sunken.push(c.tile);
    } else if (coastNow && onShore(next, c.tile)) out.lost.push(c);
  }
  if (out.lost.length === 0) return out;
  if (out.sunken.length > 0) p.sunken = [...new Set([...(p.sunken ?? []), ...out.sunken])];
  rememberPlanet(p, { year: world.year, kind: 'flooded', value: out.lost.length });
  emit(world, {
    type: 'city_flooded',
    id: p.id,
    hostId: p.hostId,
    cities: out.lost.length,
    sunken: out.sunken.length,
    planet: planetName(p),
    x: host.x,
    y: host.y,
  });
  const lostByCiv = new Map<number, number>();
  for (const c of out.lost) lostByCiv.set(c.civId, (lostByCiv.get(c.civId) ?? 0) + 1);
  out.regressed = regressLosers(world, rules, cities, lostByCiv, 'climate');
  return out;
}
