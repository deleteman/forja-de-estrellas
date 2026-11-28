// Supervolcán: un planeta rocoso con montañas tiene `chancePer100My` de que una estalle cada 100 M
// años. Deja un cráter de radio `craterRadius`, destruye las ciudades a `cityRadius` (la regla de
// siempre: si es la mitad, baja una etapa) y vacía de vida la zona a `lifeRadius` durante `lifeMy`
// (como la plaga). El frío de −2 °C lo pone el clima al leer `supervolcano` (pulses de
// climate.json). Azar propio. Nada aquí dibuja: el evento lleva la casilla para la ceniza.
// Si en el planeta vive una Electrónica (defenses.ts), lo ve venir: queda apuntado en
// `p.eruption` y estalla `warnMy` M años después con la zona evacuada (sin bajar de etapa ni
// perder cosechas; las ciudades se fundan en otro sitio).
import type { Rules } from '../../rules/config';
import { DISASTERS, chanceIn } from '../../rules/naturalDisasters';
import { brushTiles, tileLevel } from '../../rules/surface';
import { lifeLayer } from '../../rules/surfaceLife';
import type { Body } from '../bodies';
import { planetCivIds } from '../civ';
import { CRATER } from '../nuclear';
import { planetName, rememberPlanet, type Planet } from '../planets';
import { emit, type World } from '../state';
import { planetSurface, surfaceLifeInput } from '../surface';
import { regressLosers } from '../surfaceDisasters';
import { naturalRandom } from './common';
import { defenderOf, recordDefense } from './defenses';
import type { NaturalDisaster } from './types';

const SALT = 0x50e1;

export const supervolcano: NaturalDisaster = {
  id: 'supervolcano',
  update({ world, rules, p, host, years }) {
    if (p.cls === 'giant') return;
    const d = DISASTERS.supervolcano;
    // El que se vio venir estalla a su hora, evacuado si sigue ahí quien lo vio.
    if (p.eruption) {
      if (world.year < p.eruption.year) return;
      const { tile, civId } = p.eruption;
      p.eruption = undefined;
      eruptAt(world, rules, p, host, tile, { evacuated: planetHasCiv(p, civId) });
      return;
    }
    const random = naturalRandom(world, p, SALT);
    if (random() >= chanceIn(d.chancePer100My, years)) return;
    const map = planetSurface(world, rules, p, host);
    if (map.banded) return;
    const mountains: number[] = [];
    for (let k = 0; k < map.rel.length; k++) {
      if (tileLevel(map.rel[k]!, rules.surface) === 'mountain') mountains.push(k);
    }
    if (mountains.length === 0) return;
    const tile = mountains[Math.floor(random() * mountains.length)]!;
    const guard = defenderOf(world, rules, p, 'supervolcano');
    if (guard) {
      p.eruption = { tile, year: world.year + d.warnMy * 1e6, civId: guard.civ.id };
      recordDefense(world, p, host, guard.civ, guard.defense, { tile, inMy: d.warnMy });
      return;
    }
    eruptAt(world, rules, p, host, tile);
  },
};

/** Estalla un supervolcán en la casilla `tile` (también para el pincel, más adelante). */
export function eruptAt(
  world: World,
  rules: Rules,
  p: Planet,
  host: Body,
  tile: number,
  opts: { evacuated?: boolean; god?: boolean } = {},
): { cities: number; regressed: string[] } {
  const d = DISASTERS.supervolcano;
  const map = planetSurface(world, rules, p, host);
  const cities = lifeLayer(map, surfaceLifeInput(world, rules, p), rules.surface).cities;
  const edits = { ...(p.surface ?? {}) };
  for (const k of brushTiles(tile, d.craterRadius, map.cols, map.rows)) {
    if (map.rel[k]! >= 0) edits[k] = CRATER;
  }
  p.surface = edits;
  const reach = new Set(brushTiles(tile, d.cityRadius, map.cols, map.rows));
  const lost = cities.filter((c) => reach.has(c.tile));
  const until = world.year + d.lifeMy * 1e6;
  const alive = (p.blights ?? []).filter((b) => world.year < b.until);
  p.blights = [...alive, { tile, radius: d.lifeRadius, until }];
  const evacuated = opts.evacuated === true;
  rememberPlanet(p, {
    year: world.year,
    kind: 'supervolcano',
    value: lost.length,
    tile,
    ...(evacuated && { from: 'evacuated' }),
  });
  emit(world, {
    type: 'supervolcano',
    id: p.id,
    hostId: p.hostId,
    tile,
    cities: lost.length,
    evacuated,
    god: opts.god === true,
    planet: planetName(p),
    x: host.x,
    y: host.y,
  });
  // Evacuada, la gente se fue a tiempo: nadie baja de etapa.
  if (evacuated) return { cities: lost.length, regressed: [] };
  const lostByCiv = new Map<number, number>();
  for (const c of lost) lostByCiv.set(c.civId, (lostByCiv.get(c.civId) ?? 0) + 1);
  return {
    cities: lost.length,
    regressed: regressLosers(world, rules, cities, lostByCiv, 'supervolcano'),
  };
}

/** ¿Sigue viviendo la civilización `civId` en el planeta? */
function planetHasCiv(p: Planet, civId: number): boolean {
  return planetCivIds(p).includes(civId);
}

/**
 * El dios provoca un supervolcán (pincel Volcán pulsado sobre una montaña): el mismo de siempre,
 * con `god` en el evento para los logros. Solo en una montaña de un planeta con suelo.
 */
export function godEruption(
  world: World,
  rules: Rules,
  p: Planet,
  host: Body,
  tile: number,
): boolean {
  if (p.cls === 'giant') return false;
  const map = planetSurface(world, rules, p, host);
  if (map.banded || !(tile >= 0 && tile < map.rel.length)) return false;
  if (tileLevel(map.rel[tile]!, rules.surface) !== 'mountain') return false;
  eruptAt(world, rules, p, host, tile, { god: true });
  return true;
}
