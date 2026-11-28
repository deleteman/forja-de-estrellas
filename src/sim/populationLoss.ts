// Lo que le quita población a un planeta (fase 9, anexo 1 § 3 y § 5): el clima a +3 o −2 °C
// (cosechas perdidas, `pop_-25` en climate.json) y el supervolcán, que se lleva `popLoss` durante
// `harvestMy` M años si la zona no estaba evacuada. Se deriva del estado (el umbral del clima, la
// historia): no se guarda nada.
// Cada causa es una entrada de POPULATION_LOSSES; la población multiplica todas.
import { climateEffects } from '../rules/climate';
import { DISASTERS } from '../rules/naturalDisasters';
import type { Planet } from './planets';
import type { World } from './state';

export interface PopulationLoss {
  id: string;
  /** Por qué baja, para la ficha («el clima»). */
  reason: string;
  /** Lo que queda de la población por esta causa (1: nada que perder). */
  factor(world: World, p: Planet): number;
}

/** ¿Estalló un supervolcán en el planeta hace menos de `harvestMy` M años? */
function recentEruption(world: World, p: Planet): boolean {
  const since = world.year - DISASTERS.supervolcano.harvestMy * 1e6;
  return p.history.some(
    (h) =>
      h.kind === 'supervolcano' &&
      h.from !== 'evacuated' &&
      h.year >= since &&
      h.year <= world.year,
  );
}

export const POPULATION_LOSSES: readonly PopulationLoss[] = [
  {
    id: 'climate',
    reason: 'el clima',
    factor: (_world, p) => (p.cls === 'giant' ? 1 : climateEffects(p.climateLevel ?? 0).popFactor),
  },
  {
    id: 'supervolcano',
    reason: 'cosechas perdidas por el supervolcán',
    factor: (world, p) => (recentEruption(world, p) ? 1 - DISASTERS.supervolcano.popLoss : 1),
  },
];

/** Las causas que ahora le quitan población, con lo que deja cada una. */
export function populationLosses(
  world: World,
  p: Planet,
): Array<{ id: string; reason: string; factor: number }> {
  return POPULATION_LOSSES.map((l) => ({
    id: l.id,
    reason: l.reason,
    factor: l.factor(world, p),
  })).filter((l) => l.factor < 1);
}

/** Lo que queda de la población con todas las causas juntas (1 si no hay ninguna). */
export function populationLossFactor(world: World, p: Planet): number {
  return populationLosses(world, p).reduce((f, l) => f * l.factor, 1);
}
