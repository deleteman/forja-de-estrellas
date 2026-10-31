// Catástrofes que afectan a la vida (sección 7 del GDD). Cada una es una estrategia: qué eventos
// del diario la provocan y a qué planetas alcanza. Una catástrofe nueva (fogonazo, rayos gamma...)
// es una entrada más en CATASTROPHES; la vida no sabe de dónde vienen.
import type { Rules } from '../rules/config';
import type { Body } from './bodies';
import type { SimEvent } from './events';
import type { Planet } from './planets';

export interface Catastrophe {
  id: string;
  /** ¿Es este evento una catástrofe de este tipo? */
  matches(event: SimEvent, rules: Rules): boolean;
  /** ¿Alcanza a este planeta (con su estrella)? */
  reaches(event: SimEvent, planet: Planet, host: Body, rules: Rules): boolean;
}

/** Supernova (o kilonova) a supernovaDangerCells celdas o menos, si son peligrosas. */
const nearbySupernova: Catastrophe = {
  id: 'supernova',
  matches: (e, rules) => rules.laws.dangerousSupernovae && rules.life.dangerEvents.includes(e.type),
  reaches: (e, _planet, host, rules) =>
    typeof e.x === 'number' &&
    typeof e.y === 'number' &&
    Math.hypot(host.x - e.x, host.y - e.y) <= rules.life.supernovaDangerCells,
};

export const CATASTROPHES: Catastrophe[] = [nearbySupernova];

/** La catástrofe de ese evento, si es una. */
export function catastropheFor(event: SimEvent, rules: Rules): Catastrophe | undefined {
  return CATASTROPHES.find((c) => c.matches(event, rules));
}
