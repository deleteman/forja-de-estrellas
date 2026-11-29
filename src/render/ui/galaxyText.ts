// Lo que la ficha de una estrella dice de su galaxia (sim/galaxy.ts): el supermasivo, cuántas
// estrellas giran a su alrededor; una estrella ligada, alrededor de quién gira.
import { displayName, type Body } from '../../sim/bodies';
import { galaxySize } from '../../sim/galaxy';
import { findBody, type World } from '../../sim/state';

/**
 * Con la escala de la regla (10 años luz por celda) una galaxia del juego mide unos 6.000 años
 * luz: es una galaxia enana, como la Nube Pequeña de Magallanes. Del más largo al más corto.
 */
export function galaxyText(world: World, body: Body): string | readonly string[] | null {
  if (body.supermassive) {
    const n = galaxySize(world, body);
    const stars = n === 1 ? '1 estrella' : `${n} estrellas`;
    return [`enana, ${stars}`, stars];
  }
  if (body.boundTo === undefined) return null;
  const center = findBody(world, body.boundTo);
  return center ? `gira en ${displayName(center)}` : null;
}
