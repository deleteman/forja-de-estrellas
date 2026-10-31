// Ayudas para los poderes que solo actúan sobre planetas: fuera de un sistema, tocar una
// estrella entra en él (como la Lupa) y tocar el vacío explica qué hacer.
import type { Power } from './types';

type PlanetPower = Pick<Power, 'tapBody' | 'tapEmpty'>;

export const entersSystem: PlanetPower = {
  tapBody(env, body) {
    env.openSystem(body);
  },
  tapEmpty(env) {
    env.notify('Toca una estrella para entrar en su sistema');
  },
};
