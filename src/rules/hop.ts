// El salto de personas y animales (fase 11, hito 4; anexo 2 §5): no caminan, saltan. Cada salto es
// una parábola con gravedad (velocidad inicial hacia arriba y una gravedad que la frena), con un
// momento agachado antes, el tiempo en el aire y una pausa en el suelo después, aplastado al caer.
// La deformación nunca cambia el área del sprite (ancho × alto = 1). Números en rules.surface.hop.
import type { HopRules } from './config';

/** Gravedad (subceldas/s²) que hace subir `height` en un salto de `air` segundos. */
export function hopGravity(hop: HopRules): number {
  return (8 * hop.height) / (hop.air * hop.air);
}

/** Velocidad inicial hacia arriba (subceldas/s). */
export function hopLaunch(hop: HopRules): number {
  return (hopGravity(hop) * hop.air) / 2;
}

/** Altura (subceldas) a `s` segundos de despegar: v0·s − g·s²/2 (0 fuera del aire). */
export function hopHeight(s: number, hop: HopRules): number {
  if (s <= 0 || s >= hop.air) return 0;
  return hopLaunch(hop) * s - (hopGravity(hop) * s * s) / 2;
}

/** Lo que dura un salto entero: agacharse, el aire y la pausa. */
export function hopCycle(hop: HopRules): number {
  return hop.crouch + hop.air + hop.pause;
}

/** Cómo se ve a `s` segundos de empezar un salto. */
export interface HopPose {
  /** Cuánto del camino lleva (0 en el sitio de salida, 1 en el de llegada). */
  along: number;
  /** Altura sobre el suelo (subceldas). */
  lift: number;
  /** Escala del ancho y del alto (sx · sy = 1). */
  sx: number;
  sy: number;
}

const still: HopPose = { along: 0, lift: 0, sx: 1, sy: 1 };

/** Ancho que deja el área igual con un alto `sy`. */
function shape(sy: number): { sx: number; sy: number } {
  return { sx: 1 / sy, sy };
}

/**
 * La pose a `s` segundos de empezar el salto: agachado (se aplasta hacia `squash`), en el aire
 * (estirado según lo rápido que va, hasta `stretch`) y al caer (aplastado y volviendo en `land`).
 */
export function hopPose(s: number, hop: HopRules): HopPose {
  if (s < 0) return still;
  if (s < hop.crouch) {
    const k = hop.crouch > 0 ? s / hop.crouch : 1;
    return { along: 0, lift: 0, ...shape(1 - hop.squash * k) };
  }
  const t = s - hop.crouch;
  if (t < hop.air) {
    const v0 = hopLaunch(hop);
    const v = Math.abs(v0 - hopGravity(hop) * t);
    return {
      along: t / hop.air,
      lift: hopHeight(t, hop),
      ...shape(1 + (hop.stretch * v) / v0),
    };
  }
  const after = t - hop.air;
  if (after < hop.land) {
    const k = hop.land > 0 ? 1 - after / hop.land : 0;
    return { along: 1, lift: 0, ...shape(1 - hop.squash * k) };
  }
  return { along: 1, lift: 0, sx: 1, sy: 1 };
}
