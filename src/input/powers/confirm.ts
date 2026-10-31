// Los poderes destructivos preguntan antes de borrar una civilización interestelar, una sola vez
// por partida (sección 8 del GDD).
import { civsErasedBy } from '../../sim/lifePowers';
import type { Planet } from '../../sim/planets';
import type { PowerEnv } from './types';

/** ¿Se puede seguir? Pregunta si estos planetas se llevarían por delante a una interestelar. */
export function mayErase(env: PowerEnv, planets: Planet[]): boolean {
  if (env.world.apocalypseAsked) return true;
  const civs = civsErasedBy(env.world, env.rules, planets);
  if (civs.length === 0) return true;
  const names = civs.map((c) => c.name).join(', ');
  if (!env.confirm(`Esto borrará ${names}, una civilización entre las estrellas. ¿Seguro?`)) {
    return false;
  }
  env.world.apocalypseAsked = true;
  return true;
}
