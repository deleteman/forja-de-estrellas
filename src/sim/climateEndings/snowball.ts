// Bola de nieve temporal: a −3 °C sostenido `sustainMy` millones de años el planeta se hiela
// entero (`snowball_started`). La civilización pierde `cityLoss` de sus ciudades (con la regla de
// siempre: si es la mitad, baja una etapa) y, sin civilización, la vida compleja vuelve a microbios
// con `microbeChance` (azar con semilla propia). Acaba al salir del umbral (`snowball_ended`).
import { sustained } from '../../rules/climate';
import type { Rules } from '../../rules/config';
import { hashSeed, seededRandom } from '../../rules/names';
import { lifeLayer } from '../../rules/surfaceLife';
import type { Body } from '../bodies';
import { planetCivIds } from '../civ';
import { planetName, rememberPlanet, type Planet } from '../planets';
import { emit, type World } from '../state';
import { planetSurface, surfaceLifeInput } from '../surface';
import { regressLosers } from '../surfaceDisasters';
import type { ClimateEnding } from './types';

const SNOWBALL_SALT = 0x5a0b;

/**
 * Las civilizaciones del planeta pierden `share` de sus ciudades. Se cuentan con el mapa sin
 * clima (nivel 0): a −3 °C el mapa es todo tundra y hielo y ya no enseña ninguna.
 */
function loseCities(
  world: World,
  rules: Rules,
  p: Planet,
  host: Body,
  share: number,
): { lost: number; regressed: string[] } {
  if (p.cls === 'giant') return { lost: 0, regressed: [] };
  const map = planetSurface(world, rules, p, host, 0);
  const cities = lifeLayer(map, surfaceLifeInput(world, rules, p), rules.surface).cities;
  const lostByCiv = new Map<number, number>();
  for (const id of planetCivIds(p)) {
    const total = cities.filter((c) => c.civId === id).length;
    if (total > 0) lostByCiv.set(id, Math.ceil(total * share));
  }
  const lost = [...lostByCiv.values()].reduce((s, n) => s + n, 0);
  return { lost, regressed: regressLosers(world, rules, cities, lostByCiv, 'climate') };
}

/** ¿Vuelve a microbios la vida compleja de este planeta en esta bola de nieve? */
export function snowballRoll(world: World, p: Planet): number {
  return seededRandom(hashSeed(world.rng.seed, p.id, world.year / 1e6, SNOWBALL_SALT))();
}

export const snowballEnding: ClimateEnding = {
  id: 'snowball',
  update({ world, rules, p, host, data, sheltered }) {
    if (p.frozenSince !== undefined) {
      if ((p.climateLevel ?? 0) === data.level) return;
      const years = world.year - p.frozenSince;
      p.frozenSince = undefined;
      rememberPlanet(p, { year: world.year, kind: 'snowball', from: 'down' });
      emit(world, {
        type: 'snowball_ended',
        id: p.id,
        hostId: p.hostId,
        years,
        life: p.life !== null,
        planet: planetName(p),
        x: host.x,
        y: host.y,
      });
      return;
    }
    if (!sustained(p.climateLevel ?? 0, p.climateSince, world.year, data)) return;
    p.frozenSince = world.year;
    let cities = 0;
    let regressed: string[] = [];
    let microbes = false;
    if (p.life && !sheltered) {
      if (planetCivIds(p).length > 0) {
        ({ lost: cities, regressed } = loseCities(world, rules, p, host, data.cityLoss ?? 0));
      } else if (p.life.stage > 0 && snowballRoll(world, p) < (data.microbeChance ?? 0)) {
        p.life.stage = 0;
        p.life.stageYears = 0;
        microbes = true;
      }
    }
    rememberPlanet(p, {
      year: world.year,
      kind: 'snowball',
      from: 'up',
      value: cities,
      ...(microbes && { cause: 'microbes' }),
    });
    emit(world, {
      type: 'snowball_started',
      id: p.id,
      hostId: p.hostId,
      cities,
      regressed,
      microbes,
      planet: planetName(p),
      x: host.x,
      y: host.y,
    });
  },
};
