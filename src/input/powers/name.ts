// Nombrar: toca una estrella para ponerle nombre (y, tras «Bautizo», también a los planetas).
import type { Power } from './types';

export const name: Power = {
  id: 'name',
  label: 'Nombrar',
  icon: 'name',
  category: 'info',
  tapBody(env, body) {
    env.askName(body);
  },
  tapPlanet(env, planet) {
    if (env.hasReward('name:planets')) env.askPlanetName(planet);
    else env.notify('Pon nombre a una estrella primero');
  },
};
