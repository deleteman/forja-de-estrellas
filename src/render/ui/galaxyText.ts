// Lo que la ficha de una estrella dice de su galaxia (sim/galaxy.ts): el supermasivo, cuántas
// estrellas giran a su alrededor; una estrella ligada, alrededor de quién gira.
import { displayName, type Body } from '../../sim/bodies';
import { galaxySize } from '../../sim/galaxy';
import { findBody, type World } from '../../sim/state';

export function galaxyText(world: World, body: Body): string | null {
  if (body.supermassive) {
    const n = galaxySize(world, body);
    return n === 1 ? '1 estrella' : `${n} estrellas`;
  }
  if (body.boundTo === undefined) return null;
  const center = findBody(world, body.boundTo);
  return center ? `gira en ${displayName(center)}` : null;
}
