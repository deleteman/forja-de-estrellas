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

export type PlanetType = string;

/** Tipo de un planeta según la tabla. */
export function classifyPlanet(f: PlanetFacts, rules: Rules): PlanetType {
  const t = planetTemp(f, rules);
  for (const type of PLANET_TYPES) {
    if (type.cls === f.cls && type.test(f, t, rules)) return type.id;
  }
  return f.cls === 'giant' ? 'gas_giant' : 'rocky';
}
