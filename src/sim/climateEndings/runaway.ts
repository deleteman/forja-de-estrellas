// Invernadero descontrolado (efecto Venus): a +4 °C sostenido en la parte interior de la zona
// templada, el clima se dispara y en `lavaInMy` millones de años el planeta es un mundo de lava
// (`runaway_greenhouse` al empezar; el cambio de tipo llega con causa `climate`) y muere todo
// (`life_ended` con causa `runaway_greenhouse`). No tiene vuelta: el clima ya no baja solo.
import { greenhouseClimate, innerTemperate, sustained } from '../../rules/climate';
import type { Rules } from '../../rules/config';
import { planetTemp } from '../../rules/planets';
import type { Body } from '../bodies';
import { planetCivIds } from '../civ';
import { endLife } from '../lifeState';
import { planetClimateC, planetFacts, planetName, rememberPlanet, type Planet } from '../planets';
import { emit } from '../state';
import type { ClimateEnding } from './types';

/** La tendencia del clima con la que el planeta pasa de la temperatura de lava. */
export function lavaClimate(p: Planet, host: Body, rules: Rules, overshootK: number): number {
  const offsets = planetClimateC(p) - (p.climate ?? 0);
  const bare = planetTemp({ ...planetFacts(p, host, rules), climateC: 0 }, rules);
  return rules.planets.lavaK + overshootK - bare - offsets;
}

export const runawayEnding: ClimateEnding = {
  id: 'runaway',
  update({ world, rules, p, host, data, sheltered }) {
    const g = p.greenhouse;
    if (!g) {
      if (p.cls === 'giant') return;
      if (!sustained(p.climateLevel ?? 0, p.climateSince, world.year, data)) return;
      const { luminosity } = planetFacts(p, host, rules);
      if (!innerTemperate(p.distance, luminosity, data.zoneShare ?? 0.5, rules)) return;
      p.greenhouse = {
        start: world.year,
        until: world.year + (data.lavaInMy ?? 0) * 1e6,
        fromC: p.climate ?? 0,
      };
      rememberPlanet(p, { year: world.year, kind: 'greenhouse', value: data.lavaInMy });
      emit(world, {
        type: 'runaway_greenhouse',
        id: p.id,
        hostId: p.hostId,
        lavaInMy: data.lavaInMy,
        hasCiv: planetCivIds(p).length > 0,
        planet: planetName(p),
        x: host.x,
        y: host.y,
      });
      return;
    }
    if (g.done) return;
    p.climate = greenhouseClimate(g, lavaClimate(p, host, rules, data.overshootK ?? 0), world.year);
    if (world.year < g.until) return;
    g.done = true;
    if (p.life && !sheltered) endLife(world, rules, p, 'runaway_greenhouse');
  },
};
