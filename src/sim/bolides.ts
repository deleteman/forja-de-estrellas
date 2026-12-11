// Cometas y asteroides lanzados a un planeta (sección 6 del GDD): no llegan al instante. Viajan
// `planets.bolides.travelSeconds` segundos reales desde fuera del sistema, chocan (y solo entonces
// hacen su efecto) y el golpe se ve `aftermathSeconds` más. Avanzan también en pausa, como los
// choques de planetas. Cada tipo es una entrada de BOLIDE_KINDS. Nada aquí dibuja.
import type { Rules } from '../rules/config';
import { cometHit, findPlanet, giftAsteroid, type Planet } from './planets';
import type { World } from './state';
import { helpTerraform } from './terraformGod/registry';

/** Un bólido en camino (o ya estrellado, mientras se ve el golpe). */
export interface Bolide {
  id: number;
  /** Clave de BOLIDE_KINDS: 'comet' o 'asteroid'. */
  kind: string;
  planetId: number;
  hostId: number;
  /** Elemento que lleva un asteroide de regalo (null en un cometa). */
  z: number | null;
  seconds: number;
  /** Ya ha chocado (su efecto ya está hecho). */
  hit: boolean;
}

/** Lo que hace cada tipo de bólido: si puede salir y qué pasa al chocar. */
export interface BolideKind {
  canLaunch(world: World, z: number | null): boolean;
  land(world: World, rules: Rules, p: Planet, b: Bolide): void;
}

export const BOLIDE_KINDS: Record<string, BolideKind> = {
  /** Cometa de hielo: al chocar sube el agua del planeta (un nivel de la obra, si la hay). */
  comet: {
    canLaunch: () => true,
    land: (world, rules, p) =>
      helpTerraform(world, rules, p, 'comet', { effect: () => cometHit(world, rules, p) }),
  },
  /** Asteroide de regalo: trae un elemento ya descubierto (el que le falte al suelo de la obra). */
  asteroid: {
    canLaunch: (world, z) => z !== null && !!world.discovered[z],
    land: (world, rules, p, b) => {
      const z = b.z;
      if (z === null) return;
      helpTerraform(world, rules, p, 'asteroid', {
        z,
        effect: () => giftAsteroid(world, rules, p, z),
      });
    },
  },
};

/** Lanza un bólido al planeta. Devuelve null si ese tipo no puede salir (elemento sin forjar). */
export function launchBolide(
  world: World,
  p: Planet,
  kind: string,
  z: number | null = null,
): Bolide | null {
  const def = BOLIDE_KINDS[kind];
  if (!def || !def.canLaunch(world, z)) return null;
  const b: Bolide = {
    id: world.nextBolideId++,
    kind,
    planetId: p.id,
    hostId: p.hostId,
    z,
    seconds: 0,
    hit: false,
  };
  world.bolides.push(b);
  return b;
}

/** Avanza los bólidos en segundos reales: chocan al llegar y se quitan al acabar el golpe. */
export function advanceBolides(world: World, rules: Rules, seconds: number): void {
  if (world.bolides.length === 0) return;
  const r = rules.planets.bolides;
  world.bolides = world.bolides.filter((b) => {
    b.seconds += seconds;
    const done = b.seconds >= r.travelSeconds + r.aftermathSeconds;
    if (b.hit) return !done;
    const p = findPlanet(world, b.planetId);
    // El planeta ya no está (destruido, tragado...): el bólido se pierde en el vacío.
    if (!p) return false;
    b.hostId = p.hostId;
    if (b.seconds < r.travelSeconds) return true;
    b.hit = true;
    BOLIDE_KINDS[b.kind]?.land(world, rules, p, b);
    return !done;
  });
}

/** Progreso: 0–1 del viaje y 0–1 del golpe (null antes de chocar). */
export function bolideProgress(
  b: Bolide,
  rules: Rules,
): { travel: number; aftermath: number | null } {
  const r = rules.planets.bolides;
  const travel = Math.min(1, b.seconds / Math.max(r.travelSeconds, 1e-6));
  if (!b.hit) return { travel, aftermath: null };
  const after = (b.seconds - r.travelSeconds) / Math.max(r.aftermathSeconds, 1e-6);
  return { travel: 1, aftermath: Math.min(1, Math.max(0, after)) };
}
