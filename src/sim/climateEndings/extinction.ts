// Extinción por calor: a +4 °C sostenido `sustainMy` millones de años, la civilización muere y de
// la vida solo quedan los microbios (`climate_extinction`, historia `climate_extinction`). Mientras
// siga el calor, la vida compleja que vuelva a salir tampoco aguanta.
import { sustained } from '../../rules/climate';
import { stageAt } from '../../rules/life';
import { planetCivIds } from '../civ';
import { planetName, rememberPlanet } from '../planets';
import { emit } from '../state';
import { cullToMicrobes } from './common';
import type { ClimateEnding } from './types';

export const extinctionEnding: ClimateEnding = {
  id: 'extinction',
  update({ world, rules, p, host, data, sheltered }) {
    if (!p.life || sheltered) return;
    if (!sustained(p.climateLevel ?? 0, p.climateSince, world.year, data)) return;
    if (p.life.stage === 0 && planetCivIds(p).length === 0) return;
    const stage = stageAt(p.life.stage, rules)?.id;
    const civs = cullToMicrobes(world, rules, p, 'climate');
    rememberPlanet(p, {
      year: world.year,
      kind: 'climate_extinction',
      value: stage,
      ...(civs[0] && { who: civs[0] }),
    });
    emit(world, {
      type: 'climate_extinction',
      id: p.id,
      hostId: p.hostId,
      stage,
      civs,
      planet: planetName(p),
      x: host.x,
      y: host.y,
    });
  },
};
