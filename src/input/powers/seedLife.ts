// Sembrar vida: pone microbios en un planeta. Si no cumple las condiciones, mueren.
import { seedLife as seed } from '../../sim/lifePowers';
import { entersSystem } from './planetOnly';
import type { Power } from './types';

const MESSAGES = {
  ok: '¡Vida!',
  died: 'Los microbios no sobreviven aquí',
  has_life: 'Ya tiene vida',
  no_star: 'No tiene estrella',
} as const;

export const seedLife: Power = {
  id: 'seed_life',
  label: 'Sembrar vida',
  short: 'Semilla',
  icon: 'leaf',
  category: 'life',
  requires: 'power:seed_life',
  ...entersSystem,
  tapPlanet(env, planet) {
    env.notify(MESSAGES[seed(env.world, env.rules, planet)]);
  },
};
