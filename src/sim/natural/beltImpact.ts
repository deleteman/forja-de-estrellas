// Impacto de cinturón: cada planeta rocoso de un sistema con cinturón tiene una probabilidad de
// que le caiga un asteroide, más alta cuanto más cerca está su órbita de la del cinturón
// (`beltChancePer100My`). Cae en una casilla al azar como el pincel Meteorito (cráter de su radio;
// −1 °C lo pone el clima con el pulse de `belt_impact`), deja en el planeta los elementos del
// cinturón y lo vacía un poco (`belt.left`); vacío, el cinturón desaparece (`belt_emptied`). Si cae
// en el mar, una ola barre la costa a `waveRadius` (`wave`, `ports`: ciudades de la orilla, solo
// para verse: los puertos salen de las ciudades y vuelven). Azar propio. Una Espacial en su
// planeta natal o una Interestelar en cualquiera de los suyos lo desvía (defenses.ts): pasa de
// largo, no cae ni vacía el cinturón.
import type { Rules } from '../../rules/config';
import { DISASTERS, beltChancePer100My, chanceIn } from '../../rules/naturalDisasters';
import { brushTiles, neighbors } from '../../rules/surface';
import { lifeLayer } from '../../rules/surfaceLife';
import type { Body } from '../bodies';
import type { Belt, Planet } from '../planets';
import { emit, type World } from '../state';
import { planetSurface, surfaceLifeInput } from '../surface';
import { strikeSurface } from '../surfaceDisasters';
import { naturalRandom, systemBelts } from './common';
import { defenderOf, recordDefense } from './defenses';
import type { NaturalDisaster } from './types';

const SALT = 0xbe17;

/** Ciudades en la orilla a `radius` de una casilla de mar (las que barre la ola). */
function waveCities(world: World, rules: Rules, p: Planet, host: Body, tile: number): number {
  const map = planetSurface(world, rules, p, host);
  const reach = new Set(brushTiles(tile, DISASTERS.beltImpact.waveRadius, map.cols, map.rows));
  const cities = lifeLayer(map, surfaceLifeInput(world, rules, p), rules.surface).cities;
  return cities.filter(
    (c) =>
      reach.has(c.tile) && neighbors(c.tile, map.cols, map.rows).some((nb) => map.rel[nb]! < 0),
  ).length;
}

/** Un asteroide del cinturón `belt` cae en la casilla `tile` del planeta. */
export function beltStrike(
  world: World,
  rules: Rules,
  p: Planet,
  host: Body,
  belt: Belt,
  tile: number,
  random: () => number,
): void {
  const map = planetSurface(world, rules, p, host);
  const wave = map.rel[tile]! < 0;
  const ports = wave ? waveCities(world, rules, p, host, tile) : 0;
  const gained = belt.elements.filter((z) => !p.elements.includes(z));
  if (gained.length > 0) p.elements = [...p.elements, ...gained].sort((a, b) => a - b);
  strikeSurface(world, rules, p, 'meteor', tile, {
    event: 'belt_impact',
    from: 'belt',
    extra: { tile, beltId: belt.id, wave, ports, elements: gained },
    random,
  });
  belt.left = (belt.left ?? 1) - DISASTERS.beltImpact.depletePerImpact;
  if (belt.left > 1e-9) return;
  world.belts = world.belts.filter((b) => b !== belt);
  emit(world, { type: 'belt_emptied', id: belt.id, hostId: belt.hostId, x: host.x, y: host.y });
}

export const beltImpact: NaturalDisaster = {
  id: 'belt_impact',
  update({ world, rules, p, host, years }) {
    if (p.cls === 'giant') return;
    const random = naturalRandom(world, p, SALT);
    for (const belt of systemBelts(world, p)) {
      const chance = chanceIn(beltChancePer100My(p.distance, belt.distance), years);
      if (random() >= chance) continue;
      const map = planetSurface(world, rules, p, host);
      if (map.banded) return;
      const guard = defenderOf(world, rules, p, 'belt_impact');
      if (guard) {
        recordDefense(world, p, host, guard.civ, guard.defense, { beltId: belt.id });
        return;
      }
      beltStrike(world, rules, p, host, belt, Math.floor(random() * map.rel.length), random);
      return;
    }
  },
};
