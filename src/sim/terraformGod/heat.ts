// Calentar o Enfriar sobre el mundo que se terraforma: si va hacia donde hace falta, el paso de la
// temperatura se hace de golpe (todos sus escalones, con heatPlanet como el poder de siempre). Si va
// al revés, no es ayuda: el poder hace lo suyo y la obra lo deshará.
import { heatStepsFor } from '../../rules/terraform';
import { heatPlanet, planetClimate } from '../planets';
import { planetProjects } from './targets';
import type { GodHelp } from './types';

function heatHelp(power: string, dir: 1 | -1): GodHelp {
  return {
    power,
    projects: planetProjects,
    apply: (c) => {
      if (c.project.step !== 'temperature') return null;
      const n = heatStepsFor(planetClimate(c.planet, c.host, c.rules).tempK, c.rules);
      if (n === 0 || Math.sign(n) !== dir) return null;
      for (let i = 0; i < Math.abs(n); i++) heatPlanet(c.world, c.rules, c.planet, dir);
      return 'temperature';
    },
  };
}

export const warmHelp = heatHelp('heat', 1);
export const coolHelp = heatHelp('cool', -1);
