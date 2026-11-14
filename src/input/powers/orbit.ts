// Poner en órbita: toca dos cuerpos; el más ligero gira alrededor del más pesado, sin importar
// el orden. Los dos quedan ligados en un sistema múltiple (sim/multiples.ts): muy cerca, en
// pareja cerrada; si el centro ya tiene sistema, el ligero entra por fuera. Mientras se elige el centro se ven los dos
// alcances: el de la pareja cerrada (se pasan gas) y el máximo de la gravedad.
import type { Rules } from '../../rules/config';
import { bindReach } from '../../rules/multiples';
import { drawText } from '../../render/font';
import { currentRadius } from '../../sim/bodies';
import { bindStars, type BindOutcome } from '../../sim/multiples';
import { findBody } from '../../sim/world';
import { drawRing } from '../../render/starLayer';
import type { Power } from './types';

let firstId: number | null = null;

/** Un alcance que se dibuja alrededor de la primera estrella elegida. */
export interface OrbitRange {
  cells: number;
  label: string;
  color: string;
}

/**
 * Los alcances de Órbita alrededor de una estrella de `mass` soles: a tightCells o menos queda en
 * pareja cerrada (las dos se pasan gas si una es gigante roja o enana blanca); hasta bindReach,
 * pareja lejana, que no se toca. Si el centro pesa más, liga desde más lejos. Un supermasivo
 * (`supermassive`) no forma parejas: pone en órbita a cualquiera hasta `supermassive.reachCells`
 * (sim/multiples.ts `orbitGalaxy`).
 */
export function orbitRanges(rules: Rules, mass = 1, supermassive = false): OrbitRange[] {
  if (supermassive) {
    return [{ cells: rules.supermassive.reachCells, label: 'Galaxia: gira a su alrededor', color: '#7a9aff' }];
  }
  return [
    { cells: rules.multiples.tightCells, label: 'Cerrada: se pasan gas', color: '#ffb07a' },
    { cells: bindReach(mass, rules), label: 'Lejana', color: '#7a9aff' },
  ];
}

/** Lo que se avisa según cómo acabe (los éxitos los cuenta el diario). */
const BIND_TEXT: Partial<Record<BindOutcome, string>> = {
  too_far: 'Demasiado lejos: su gravedad no llega',
  full: 'Ese sistema ya no admite más estrellas',
  off_map: 'Esa órbita se saldría del mapa: aleja el centro del borde',
  same: 'Ya giran juntas',
};

// Llega con el rango Arquitecto (fase 6); hasta entonces es gratis.
export const orbit: Power = {
  id: 'orbit',
  label: 'Órbita',
  icon: 'orbit',
  category: 'move',
  tapBody(env, body) {
    const first = firstId === null ? undefined : findBody(env.world, firstId);
    if (!first || first.id === body.id) {
      firstId = body.id;
      if (body.supermassive) {
        env.notify(
          `Ahora toca una estrella a ${env.rules.supermassive.reachCells} casillas o menos: girará alrededor del agujero`,
        );
        return;
      }
      const close = env.rules.multiples.tightCells;
      env.notify(
        `Ahora toca la otra: la ligera girará alrededor de la pesada. A ${close} casillas o menos, se pasan gas; un centro pesado liga desde más lejos`,
      );
      return;
    }
    const said = BIND_TEXT[bindStars(env.world, env.rules, first, body)];
    if (said) env.notify(said);
    firstId = null;
  },
  tapEmpty() {
    firstId = null;
  },
  draw({ ctx, camera, env, timeSec }) {
    if (firstId === null) return;
    const body = findBody(env.world, firstId);
    if (!body) {
      firstId = null;
      return;
    }
    const [sx, sy] = camera.toScreen(body.x, body.y);
    const r = currentRadius(body, env.rules) * camera.cellPx + 4 + Math.sin(timeSec * 6);
    drawRing(ctx, sx, sy, r, '#9affb0');
    for (const range of orbitRanges(env.rules, body.mass, body.supermassive)) {
      const rr = range.cells * camera.cellPx;
      drawRing(ctx, sx, sy, rr, range.color);
      drawText(ctx, range.label, Math.round(sx), Math.round(sy - rr - 7), range.color, 1, 'center');
    }
  },
};
