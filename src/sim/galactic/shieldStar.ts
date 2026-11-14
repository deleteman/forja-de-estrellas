// Apartar su estrella de un peligro: si un agujero negro o una estrella que acabará en supernova
// (ya en sus últimas fases) está a `galactic.shield.dangerCells` o menos de uno de sus sistemas,
// la empuja en dirección contraria como el poder Empujar (`pushImpulse`, arrastre de
// `shield.pushCells`). Evento `galactic_shield`. Las estrellas de un sistema múltiple van sobre
// raíles: esas no se mueven.
import type { Rules } from '../../rules/config';
import { deathKindForMass } from '../../rules/stars';
import { displayName, isAliveStar, type Body } from '../bodies';
import { pushImpulse } from '../godPowers';
import { emit, findBody, type World } from '../state';
import type { GalacticAbility } from './types';

/** ¿Es un peligro para una estrella cercana? */
export function isDanger(b: Body, rules: Rules): boolean {
  if (b.phase === 'black_hole') return true;
  if (!isAliveStar(b) || b.phase === 'main_sequence') return false;
  const death = deathKindForMass(b.mass, rules);
  return death === 'supernova' || death === 'direct_collapse';
}

/** El peligro más cercano a `star` (que no sea de los suyos), si hay alguno al alcance. */
export function nearestDanger(
  world: World,
  rules: Rules,
  star: Body,
  own: readonly number[],
): Body | null {
  const reach = rules.life.galactic.shield.dangerCells;
  let best: Body | null = null;
  let bestD = reach;
  for (const b of world.bodies) {
    if (b === star || own.includes(b.id) || !isDanger(b, rules)) continue;
    const d = Math.hypot(b.x - star.x, b.y - star.y);
    if (d <= bestD) {
      bestD = d;
      best = b;
    }
  }
  return best;
}

export const shieldStar: GalacticAbility = {
  ability: 'shieldStar',
  act(world, rules, civ) {
    for (const id of civ.systems) {
      const star = findBody(world, id);
      if (!star || star.systemId !== undefined) continue;
      const danger = nearestDanger(world, rules, star, civ.systems);
      if (!danger) continue;
      const dx = star.x - danger.x;
      const dy = star.y - danger.y;
      const d = Math.hypot(dx, dy) || 1;
      const cells = rules.life.galactic.shield.pushCells;
      const [ix, iy] = pushImpulse(star, (dx / d) * cells, (dy / d) * cells, rules);
      star.vx += ix;
      star.vy += iy;
      emit(world, {
        type: 'galactic_shield',
        civId: civ.id,
        name: civ.name,
        starId: star.id,
        star: displayName(star),
        dangerId: danger.id,
        danger: displayName(danger),
        x: star.x,
        y: star.y,
      });
      return true;
    }
    return false;
  },
};
