// Cometa y Asteroide lanzados al mundo que se terraforma. Lo que traen lo pone el propio bólido al
// chocar (cometHit, giftAsteroid): un cometa es un nivel de la barra de agua y un asteroide con un
// CHNOPS que falta es esa parte del suelo. Aquí solo se mira si le sirve a la obra, para contarlo.
import { missingChnops } from '../../rules/terraform';
import { stepById } from '../terraformSteps/registry';
import { planetProjects } from './targets';
import type { GodHelp } from './types';

export const cometHelp: GodHelp = {
  power: 'comet',
  projects: planetProjects,
  apply: (c) => (stepById('water')!.units(c) > 0 ? 'water' : null),
};

export const asteroidHelp: GodHelp = {
  power: 'asteroid',
  projects: planetProjects,
  apply: (c) =>
    c.z !== undefined && missingChnops(c.planet.elements, c.rules).includes(c.z) ? 'element' : null,
};
