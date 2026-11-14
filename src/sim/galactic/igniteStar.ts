// Encender una estrella con el gas de su territorio: busca, a `galactic.ignite.radiusCells` de uno
// de sus sistemas, el punto con más gas (lejos de cualquier cuerpo) y, si el círculo de Comprimir
// junta `ignite.minSolar` soles o más, lo comprime como el poder (`createProtostar`, `gatherGas`,
// `releaseProtostar`: nace con su `star_born` de siempre). Evento `galactic_ignite`.
import type { Rules } from '../../rules/config';
import { displayName, type Body } from '../bodies';
import { cellX, cellY } from '../chunks';
import { densityAt, forEachInCircle } from '../gas';
import { createProtostar, gatherGas, protostarOutcome, releaseProtostar } from '../protostar';
import { emit, findBody, type World } from '../state';
import type { GalacticAbility } from './types';

/** Soles que juntaría Comprimir de una vez en (x, y) (con el mismo peso por distancia). */
export function gasAt(world: World, rules: Rules, x: number, y: number): number {
  let sum = 0;
  forEachInCircle(world.gas, x, y, rules.gas.compressRadius, (i, w) => {
    sum += densityAt(world.gas, i) * w;
  });
  return sum * rules.gas.gasToSolar;
}

/** El mejor sitio para encender una estrella cerca de `star`, o null si no hay gas bastante. */
export function igniteSpot(
  world: World,
  rules: Rules,
  star: Body,
): { x: number; y: number; solar: number } | null {
  const { radiusCells, minSolar } = rules.life.galactic.ignite;
  const clear = rules.gas.compressRadius;
  let best: { x: number; y: number; solar: number } | null = null;
  forEachInCircle(world.gas, star.x, star.y, radiusCells, (i) => {
    if (densityAt(world.gas, i) <= 0) return;
    const x = cellX(i) + 0.5;
    const y = cellY(i) + 0.5;
    if (world.bodies.some((b) => Math.hypot(b.x - x, b.y - y) < clear)) return;
    const solar = gasAt(world, rules, x, y);
    if (solar >= minSolar && (!best || solar > best.solar)) best = { x, y, solar };
  });
  if (!best) return null;
  const spot = best as { x: number; y: number; solar: number };
  return protostarOutcome(spot.solar, rules) === 'star' ? spot : null;
}

export const igniteStar: GalacticAbility = {
  ability: 'igniteStar',
  act(world, rules, civ) {
    for (const id of civ.systems) {
      const home = findBody(world, id);
      if (!home) continue;
      const spot = igniteSpot(world, rules, home);
      if (!spot) continue;
      const proto = createProtostar(spot.x, spot.y);
      gatherGas(world, rules, proto, spot.x, spot.y, 1);
      const born = releaseProtostar(world, rules, proto);
      if (!born) continue;
      emit(world, {
        type: 'galactic_ignite',
        civId: civ.id,
        name: civ.name,
        starId: born.id,
        star: displayName(born),
        home: displayName(home),
        mass: born.mass,
        x: born.x,
        y: born.y,
      });
      return true;
    }
    return false;
  },
};
