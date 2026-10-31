// Cuerpos del mapa (por ahora solo estrellas) y la fábrica que los crea.
import type { Rules } from '../rules/config';
import { starRadius, starTypeForMass, type StarType } from '../rules/stars';
import type { Composition } from './gas';

export interface Body {
  id: number;
  kind: 'star';
  type: StarType;
  /** Masa en soles. */
  mass: number;
  /** Posición en celdas (con decimales). */
  x: number;
  y: number;
  /** Velocidad en celdas por paso. */
  vx: number;
  vy: number;
  /** Edad en años. */
  age: number;
  name: string;
  /** Gas del que nació (8 grupos, en densidad). Decide su metalicidad y sus planetas. */
  composition: Composition;
}

export interface StarSpec {
  mass: number;
  x: number;
  y: number;
  vx?: number;
  vy?: number;
  name?: string;
  composition?: Composition;
}

/** Fábrica de estrellas: el tipo sale siempre de la masa y de las bandas de rules.json. */
export function createStar(id: number, spec: StarSpec, rules: Rules): Body {
  return {
    id,
    kind: 'star',
    type: starTypeForMass(spec.mass, rules.stars.bands),
    mass: spec.mass,
    x: spec.x,
    y: spec.y,
    vx: spec.vx ?? 0,
    vy: spec.vy ?? 0,
    age: 0,
    name: spec.name ?? '',
    composition: spec.composition ? [...spec.composition] : [],
  };
}

/** Nombre que se enseña si el jugador no le ha puesto uno. */
export function displayName(body: Body): string {
  return body.name || `Estrella ${body.id}`;
}

/** Metalicidad (0..1) del gas del que nació: lo que no es hidrógeno ni helio. */
export function bodyMetallicity(body: Body): number {
  const total = body.composition.reduce((a, b) => a + b, 0);
  if (total <= 0) return 0;
  return Math.max(0, 1 - ((body.composition[0] ?? 0) + (body.composition[1] ?? 0)) / total);
}

/** ¿Brilla por fusión? Las enanas marrones no cuentan como estrellas vivas. */
export function isAliveStar(body: Body): boolean {
  return body.kind === 'star' && body.type !== 'brown_dwarf';
}

/** Brillo relativo (0..1). La enana marrón se va apagando hasta brownDwarfFadeMy. */
export function brightness(body: Body, rules: Rules): number {
  if (body.type !== 'brown_dwarf') return 1;
  const fade = rules.stars.brownDwarfFadeMy * 1e6;
  return Math.max(0, 1 - body.age / fade);
}

/** El cuerpo más cercano a (x, y) dentro de su radio más una tolerancia (en celdas). */
export function bodyAt(
  bodies: Body[],
  x: number,
  y: number,
  tolerance: number,
  rules: Rules,
): Body | null {
  let best: Body | null = null;
  let bestD = Infinity;
  for (const b of bodies) {
    const d = Math.hypot(b.x - x, b.y - y);
    if (d <= starRadius(b.mass, rules) + tolerance && d < bestD) {
      best = b;
      bestD = d;
    }
  }
  return best;
}
