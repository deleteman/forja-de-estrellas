// Supervolcán: un planeta rocoso con montañas tiene `chancePer100My` de que una estalle cada 100 M
// años. Deja un cráter de radio `craterRadius`, destruye las ciudades a `cityRadius` (la regla de
// siempre: si es la mitad, baja una etapa) y vacía de vida la zona a `lifeRadius` durante `lifeMy`
// (como la plaga). El frío de −2 °C lo pone el clima al leer `supervolcano` (pulses de
// climate.json). Azar propio. Nada aquí dibuja: el evento lleva la casilla para la ceniza.
import type { Rules } from '../../rules/config';
import { DISASTERS, chanceIn } from '../../rules/naturalDisasters';
import { brushTiles, tileLevel } from '../../rules/surface';
import { lifeLayer } from '../../rules/surfaceLife';
import type { Body } from '../bodies';
import { CRATER } from '../nuclear';
import { planetName, rememberPlanet, type Planet } from '../planets';
import { emit, type World } from '../state';
import { planetSurface, surfaceLifeInput } from '../surface';
import { regressLosers } from '../surfaceDisasters';
import { naturalRandom } from './common';
import type { NaturalDisaster } from './types';

const SALT = 0x50e1;

export const supervolcano: NaturalDisaster = {
  id: 'supervolcano',
  update({ world, rules, p, host, years }) {
    if (p.cls === 'giant') return;
    const d = DISASTERS.supervolcano;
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
  rememberPlanet(p, { year: world.year, kind: 'supervolcano', value: lost.length, tile });
  emit(world, {
    type: 'supervolcano',
    id: p.id,
    hostId: p.hostId,
    tile,
    cities: lost.length,
    planet: planetName(p),
    x: host.x,
    y: host.y,
  });
  const lostByCiv = new Map<number, number>();
  for (const c of lost) lostByCiv.set(c.civId, (lostByCiv.get(c.civId) ?? 0) + 1);
  return {
    cities: lost.length,
    regressed: regressLosers(world, rules, cities, lostByCiv, 'supervolcano'),
  };
}
