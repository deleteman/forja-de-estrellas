// Sembrar vida: pone microbios en un planeta. Si no cumple las condiciones, mueren, y el aviso
// dice qué faltó (para poder arreglarlo: un cometa, un asteroide con el elemento...).
import { unfitText } from '../../render/ui/planetHistory';
import { seedCheck, seedLife as seed } from '../../sim/lifePowers';
import { helpTerraform } from '../../sim/terraformGod/registry';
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
    // En un mundo que se terraforma con agua y temperatura, sus microbios hacen el aire.
    if (helpTerraform(env.world, env.rules, planet, 'seed_life').length > 0) return;
    const check = seedCheck(env.world, env.rules, planet);
    const result = seed(env.world, env.rules, planet);
    env.notify(
      result === 'died' && check ? `No sobreviven: ${unfitText(check)}` : MESSAGES[result],
    );
  },
};
