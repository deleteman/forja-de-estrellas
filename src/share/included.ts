// Escenarios incluidos (data/scenarios.json, del diseñador): los cinco retos y los cuatro escenarios
// de la sección 12 del GDD. Cada uno es un escenario con su `id`; si es un reto, su `challenge`, y
// si se compra en la tienda, la recompensa que pide (`requires`, «scenario:cementerio»).
import scenariosJson from '../../data/scenarios.json';
import type { Scenario } from './scenario';

export type IncludedScenario = Scenario & { id: string; requires?: string };

export const INCLUDED = scenariosJson as unknown as IncludedScenario[];

/** Los incluidos que son retos, en el orden del archivo. */
export function includedChallenges(): IncludedScenario[] {
  return INCLUDED.filter((s) => s.challenge);
}

/** Los incluidos que no son retos: se empiezan desde Universo nuevo. */
export function includedScenarios(): IncludedScenario[] {
  return INCLUDED.filter((s) => !s.challenge);
}

/** El incluido que da una recompensa de la tienda («scenario:cementerio»). */
export function scenarioForReward(reward: string): IncludedScenario | undefined {
  return INCLUDED.find((s) => s.requires === reward);
}

/** Un escenario para elegir en Universo nuevo. `locked` dice cómo conseguirlo (o null). */
export interface ScenarioChoice {
  id: string;
  name: string;
  description: string;
  cols: number;
  rows: number;
  locked: string | null;
}

/** Los escenarios de Universo nuevo. `lockText` dice por qué no se tiene una recompensa (o null). */
export function scenarioChoices(lockText: (reward: string) => string | null): ScenarioChoice[] {
  return includedScenarios().map((s) => ({
    id: s.id,
    name: s.name,
    description: s.description,
    cols: s.cols,
    rows: s.rows,
    locked: s.requires ? lockText(s.requires) : null,
  }));
}

/** Id con el que se guardan las medallas de un reto que llegó en un código. */
export function codeChallengeId(s: Scenario): string {
  return `code:${s.name}`;
}
