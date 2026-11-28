// Lo que comparten las catástrofes que pasan solas: su azar propio y qué hay en el sistema.
import { hashSeed, seededRandom } from '../../rules/names';
import { bombardmentEnd } from '../../rules/naturalDisasters';
import type { Belt, Planet } from '../planets';
import type { World } from '../state';

/** Azar propio de una catástrofe en un planeta y un momento (no mueve el del mundo). */
export function naturalRandom(world: World, p: Planet, salt: number): () => number {
  return seededRandom(hashSeed(world.rng.seed, p.id, world.year / 1e6, salt));
}

/** Los cinturones del sistema del planeta. */
export function systemBelts(world: World, p: Planet): Belt[] {
  return world.belts.filter((b) => b.hostId === p.hostId);
}

/** Año en que acaba el bombardeo temprano del planeta (se deriva, no se guarda). */
export function bombardmentEndOf(world: World, p: Planet): number {
  return bombardmentEnd(p.bornYear, systemBelts(world, p).length > 0);
}

/** ¿Sigue el bombardeo temprano? Mientras dure, la vida no puede empezar. */
export function inBombardment(world: World, p: Planet): boolean {
  return p.cls !== 'giant' && world.year < bombardmentEndOf(world, p);
}
