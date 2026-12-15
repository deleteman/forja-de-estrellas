// Catástrofes que afectan a la vida (sección 7 del GDD). Cada una es una estrategia: qué eventos
// del diario la provocan, a qué planetas alcanza y qué le pasa a la vida que encuentra. Una
// catástrofe nueva es una entrada más en CATASTROPHES; la vida no sabe de dónde vienen.
import { flareEffect, hasAbility, rayReaches } from '../rules/civs';
import type { Rules } from '../rules/config';
import { stageIndex } from '../rules/life';
import type { Body } from './bodies';
import type { SimEvent } from './events';
import type { Planet } from './planets';

/**
 * Lo que le pasa a la vida alcanzada: se extingue, sobrevive (y se apunta), muta y avanza o
 * retrocede una etapa, o nada.
 */
export type Outcome = 'kill' | 'survive' | 'mutate_up' | 'mutate_down' | 'none';

export interface Catastrophe {
  /** También es la causa que llevan `life_ended` y `life_survived`. */
  id: string;
  /** ¿Es este evento una catástrofe de este tipo? */
  matches(event: SimEvent, rules: Rules): boolean;
  /** ¿Alcanza a este planeta (con su estrella)? Si alcanza, reinicia su contador de estabilidad. */
  reaches(event: SimEvent, planet: Planet, host: Body, rules: Rules): boolean;
  /**
   * Qué le pasa a la vida en la etapa `stage` (`civStage`: la de su civilización, o null).
   * `roll` da un número al azar 0–1 (solo se gasta si se llama).
   */
  outcome(stage: number, civStage: number | null, rules: Rules, roll: () => number): Outcome;
}

const num = (v: unknown) => (typeof v === 'number' ? v : NaN);

/** Supernova (o kilonova) a supernovaDangerCells celdas o menos, si son peligrosas. */
const nearbySupernova: Catastrophe = {
  id: 'supernova',
  matches: (e, rules) => rules.laws.dangerousSupernovae && rules.life.dangerEvents.includes(e.type),
  reaches: (e, _planet, host, rules) =>
    Math.hypot(host.x - num(e.x), host.y - num(e.y)) <= rules.life.supernovaDangerCells,
  // Una civilización que ya vive en el espacio sobrevive.
  outcome: (_stage, civStage, rules) =>
    civStage !== null && hasAbility(civStage, 'surviveSupernova', rules) ? 'survive' : 'kill',
};

/**
 * Fogonazo de una enana roja: alcanza a sus planetas a stars.flare.radiusAU o menos (o al
 * `radiusAU` del evento: el del pincel Fogonazo llega hasta el planeta donde se suelta).
 */
const flare: Catastrophe = {
  id: 'flare',
  matches: (e) => e.type === 'flare',
  reaches: (e, planet, host, rules) =>
    host.id === e.id &&
    planet.distance <=
      (Number.isFinite(num(e.radiusAU)) ? num(e.radiusAU) : rules.stars.flare.radiusAU),
  // A los microbios y la vida compleja los mata, les provoca mutaciones (avanzan o retroceden) o
  // los deja como estaban; una civilización ya sabe protegerse.
  outcome: (stage, _civStage, rules, roll) =>
    stage < stageIndex(rules.life.civFrom, rules) ? flareEffect(roll(), rules) : 'none',
};

/**
 * Nova de una enana blanca: alcanza a sus planetas a radiusAU o menos (y a los que giran alrededor
 * de la pareja). A la vida temprana le hace lo mismo que un fogonazo; a una civilización sin
 * cúpulas la mata con civKillChance.
 */
const nova: Catastrophe = {
  id: 'nova',
  matches: (e) => e.type === 'nova',
  reaches: (e, planet, host) => {
    const own = host.id === e.id;
    const pair =
      planet.circumbinary === true && Math.hypot(host.x - num(e.x), host.y - num(e.y)) < 1;
    return (own || pair) && planet.distance <= num(e.radiusAU);
  },
  outcome: (stage, civStage, rules, roll) => {
    if (stage < stageIndex(rules.life.civFrom, rules)) return flareEffect(roll(), rules);
    if (civStage !== null && hasAbility(civStage, 'surviveClimate', rules)) return 'survive';
    return roll() < rules.remnants.nova.civKillChance ? 'kill' : 'survive';
  },
};

/** Estallido de rayos gamma: esteriliza todo lo que cruza. */
const gammaRayBurst: Catastrophe = {
  id: 'grb',
  matches: (e) => e.type === 'grb_fired',
  reaches: (e, _planet, host, rules) =>
    rayReaches(num(e.x), num(e.y), num(e.dx), num(e.dy), host.x, host.y, rules),
  outcome: () => 'kill',
};

/** Choque de planetas que deja fundido al que recibe (océano de magma): no queda nada vivo. */
const planetImpact: Catastrophe = {
  id: 'impact',
  matches: (e) => e.type === 'planet_impact' && e.molten === true,
  reaches: (e, planet) => planet.id === e.targetId,
  outcome: () => 'kill',
};

export const CATASTROPHES: Catastrophe[] = [
  nearbySupernova,
  flare,
  nova,
  gammaRayBurst,
  planetImpact,
];

/** La catástrofe de ese evento, si es una. */
export function catastropheFor(event: SimEvent, rules: Rules): Catastrophe | undefined {
  return CATASTROPHES.find((c) => c.matches(event, rules));
}
