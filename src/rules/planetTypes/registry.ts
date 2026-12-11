// Tabla de tipos de planeta, en orden de prioridad: gana el primero cuya prueba acepta el planeta.
// Un tipo nuevo es un archivo nuevo más una línea aquí (y su nombre y color en data/planets.json).
import type { Rules } from '../config';
import { planetTemp, type PlanetFacts } from '../planets';
import { carbonPlanet } from './carbon';
import { gasGiant } from './gasGiant';
import { iceGiant } from './iceGiant';
import { ironPlanet } from './iron';
import { lavaPlanet } from './lava';
import { oceanPlanet } from './ocean';
import { rockyPlanet } from './rocky';
import { snowballPlanet } from './snowball';
import { bigMoon } from './bigMoon';
import { icyMoon } from './icyMoon';
import { rockyMoon } from './rockyMoon';
import { temperateMoon } from './temperateMoon';
import { underIceOcean } from './underIceOcean';
import { volcanicMoon } from './volcanicMoon';
import type { PlanetTypeRule } from './types';

// La composición manda sobre la temperatura: un planeta de hierro sigue siéndolo aunque se tueste.
export const PLANET_TYPES: readonly PlanetTypeRule[] = [
  carbonPlanet,
  ironPlanet,
  lavaPlanet,
  snowballPlanet,
  oceanPlanet,
  rockyPlanet,
  iceGiant,
  gasGiant,
];

// Las lunas (anexo 1 § 2) tienen su propia tabla, también en orden de prioridad (nombre y color
// en data/moons.json).
export const MOON_TYPES: readonly PlanetTypeRule[] = [
  bigMoon,
  volcanicMoon,
  underIceOcean,
  icyMoon,
  temperateMoon,
  rockyMoon,
];

export type PlanetType = string;

/** Tipo de un planeta (o de una luna, si trae `moon`) según su tabla. */
export function classifyPlanet(f: PlanetFacts, rules: Rules): PlanetType {
  const t = planetTemp(f, rules);
  const table = f.moon ? MOON_TYPES : PLANET_TYPES;
  for (const type of table) {
    if (type.cls === f.cls && type.test(f, t, rules)) return type.id;
  }
  if (f.moon) return 'rocky_moon';
  return f.cls === 'giant' ? 'gas_giant' : 'rocky';
}
