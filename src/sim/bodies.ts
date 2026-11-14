// Cuerpos del mapa (estrellas y sus cadáveres) y la fábrica que los crea.
import type { Rules } from '../rules/config';
import { generationFromComposition } from '../rules/nucleosynthesis';
import { coolingProgress } from '../rules/planets';
import {
  CELL_PX,
  deathKindForMass,
  lifetimeMy,
  starRadius,
  starTypeFor,
  type StarType,
} from '../rules/stars';
import { emptyComposition, type Composition } from './gas';

/**
 * Fases de la máquina de estados de una estrella (la protoestrella vive en el poder Comprimir
 * hasta que se enciende). Las tres últimas son cadáveres.
 */
export type Phase =
  | 'main_sequence'
  | 'brown_dwarf'
  | 'red_giant'
  | 'nebula'
  | 'iron_flash'
  | 'white_dwarf'
  | 'neutron_star'
  | 'black_hole';

export const LIVING_PHASES: readonly Phase[] = ['main_sequence', 'red_giant', 'iron_flash'];
export const REMNANT_PHASES: readonly Phase[] = ['white_dwarf', 'neutron_star', 'black_hole'];
/**
 * Fases que dan luz y calor a sus planetas, y por eso pueden sostener vida: las vivas, la
 * nebulosa (la estrella sigue ahí mientras suelta sus capas) y la enana blanca que se enfría.
 */
export const SHINING_PHASES: readonly Phase[] = [...LIVING_PHASES, 'nebula', 'white_dwarf'];

export interface Body {
  id: number;
  kind: 'star';
  /** Tipo por masa (banda) con el que vive; los cadáveres conservan el último. */
  type: StarType;
  phase: Phase;
  /** Años y segundos reales que lleva en la fase actual. */
  phaseYears: number;
  phaseSeconds: number;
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
  /** 1 = nacida de gas primordial; 3 = como nuestro Sol. */
  generation: number;
  /** Gas del que nació (8 grupos + marcas, en densidad). Decide su metalicidad y sus planetas. */
  composition: Composition;
  /** Ya se tocó el elemento efímero de esta gigante roja (solo cuenta una vez). */
  ephemeralSeen?: boolean;
  /** Sistema múltiple al que pertenece (world.systems), si gira con otras estrellas. */
  systemId?: number;
  /** Perdida en el vacío del infinito (sim/void.ts): quieta hasta que algo se le acerque. */
  adrift?: boolean;
  /**
   * Agujero negro supermasivo: centro de una galaxia (sim/galaxy.ts). Su masa es la de verdad; en
   * la gravedad, el radio y los efectos cuenta como `supermassive.gravityMass` (`gravityMass`).
   */
  supermassive?: boolean;
  /** Supermasivo al que está ligada (gira a su alrededor sin rozamiento; sim/galaxy.ts). */
  boundTo?: number;
  /** Brillo de la compañera que también ilumina sus planetas (pareja cerrada). */
  companionL?: number;
  /** Enana blanca: hidrógeno tragado que aún no ha estallado en nova (soles). */
  novaFuel?: number;
  /** Enana blanca: novas que lleva por el gas que traga ella sola. */
  novas?: number;
  /** Elementos sembrados a mano en el gas del que nació o que tragó (sim/seeds.ts). */
  seeded?: number[];
}

export interface StarSpec {
  mass: number;
  x: number;
  y: number;
  vx?: number;
  vy?: number;
  name?: string;
  composition?: Composition;
  phase?: Phase;
  age?: number;
  /** Agujero negro supermasivo (centro de galaxia). */
  supermassive?: boolean;
}

/** Fábrica de cuerpos: el tipo sale siempre de la masa y de las bandas de rules.json. */
export function createStar(id: number, spec: StarSpec, rules: Rules): Body {
  const type = starTypeFor(spec.mass, rules);
  const composition = spec.composition ? [...spec.composition] : emptyComposition();
  return {
    id,
    kind: 'star',
    type,
    phase: spec.phase ?? (type === 'brown_dwarf' ? 'brown_dwarf' : 'main_sequence'),
    phaseYears: 0,
    phaseSeconds: 0,
    mass: spec.mass,
    x: spec.x,
    y: spec.y,
    vx: spec.vx ?? 0,
    vy: spec.vy ?? 0,
    age: spec.age ?? 0,
    name: spec.name ?? '',
    generation: generationFromComposition(composition),
    composition,
    ...(spec.supermassive ? { supermassive: true } : {}),
  };
}

/** Nombre que se enseña si el jugador no le ha puesto uno. */
export function displayName(body: Body): string {
  return body.name || `Estrella ${body.id}`;
}

export function isRemnant(body: Body): boolean {
  return REMNANT_PHASES.includes(body.phase);
}

/** ¿Brilla por fusión? Las enanas marrones y los cadáveres no cuentan como estrellas vivas. */
export function isAliveStar(body: Body): boolean {
  return LIVING_PHASES.includes(body.phase);
}

/** Estrella «viva» a efectos de choques: brilla o es una enana marrón. */
export function isLiving(body: Body): boolean {
  return isAliveStar(body) || body.phase === 'brown_dwarf';
}

/** Metalicidad (0..1) del gas del que nació: lo que no es hidrógeno ni helio. */
export function bodyMetallicity(body: Body): number {
  let total = 0;
  for (let g = 0; g < 8; g++) total += body.composition[g] ?? 0;
  if (total <= 0) return 0;
  return Math.max(0, 1 - ((body.composition[0] ?? 0) + (body.composition[1] ?? 0)) / total);
}

/** Brillo relativo (0..1). Las enanas marrones y las blancas se van apagando. */
export function brightness(body: Body, rules: Rules): number {
  if (body.phase === 'brown_dwarf') {
    return Math.max(0, 1 - body.age / (rules.stars.brownDwarfFadeMy * 1e6));
  }
  if (body.phase === 'white_dwarf') {
    const c = rules.remnants.whiteDwarfCooling;
    return Math.max(c.minBrightness, 1 - coolingProgress(body.phaseYears, rules));
  }
  return 1;
}

/** ¿Da luz y calor a sus planetas? (SHINING_PHASES) */
export function shinesOnPlanets(body: Body): boolean {
  return SHINING_PHASES.includes(body.phase);
}

/** Progreso (0..1) dentro de la fase de gigante roja, que dura el resto de la vida. */
export function redGiantProgress(body: Body, lifetimeYears: number, rules: Rules): number {
  const duration = lifetimeYears * (1 - rules.stars.phases.mainSequence);
  return duration > 0 ? Math.min(1, body.phaseYears / duration) : 1;
}

/** Radio actual en celdas: la gigante roja se hincha y los cadáveres son puntos. */
export function bodyRadius(body: Body, rules: Rules, giantProgress = 0): number {
  const r = rules.remnants;
  switch (body.phase) {
    case 'white_dwarf':
      return r.whiteDwarfPx / CELL_PX;
    case 'neutron_star':
      return r.neutronStarPx / CELL_PX;
    case 'black_hole':
      if (body.supermassive) return rules.supermassive.radiusCells;
      return (r.blackHolePx * Math.sqrt(body.mass)) / CELL_PX;
    case 'red_giant':
    case 'nebula': {
      const base = starRadius(body.mass, rules);
      const grow = 1 + (rules.stars.redGiantGrowth - 1) * giantProgress;
      return Math.min(base * grow, (rules.stars.radiusMax * 2) / CELL_PX);
    }
    default:
      return starRadius(body.mass, rules);
  }
}

/** Radio actual en celdas de cualquier cuerpo, teniendo en cuenta su fase. */
export function currentRadius(body: Body, rules: Rules): number {
  let progress = 0;
  if (body.phase === 'red_giant') {
    progress = redGiantProgress(body, lifetimeMy(body.mass, rules) * 1e6, rules);
  } else if (body.phase === 'nebula') {
    progress = 1;
  }
  return bodyRadius(body, rules, progress);
}

/** El cuerpo más cercano a (x, y) dentro de su radio más una tolerancia (en celdas). */
export function bodyAt(
  bodies: Body[],
  x: number,
  y: number,
  tolerance: number,
  radiusOf: (b: Body) => number,
): Body | null {
  let best: Body | null = null;
  let bestD = Infinity;
  for (const b of bodies) {
    const d = Math.hypot(b.x - x, b.y - y);
    if (d <= radiusOf(b) + tolerance && d < bestD) {
      best = b;
      bestD = d;
    }
  }
  return best;
}

/** Lo próximo que le pasa a una estrella por su edad. */
export type MilestoneKind = 'old' | 'dies' | 'explodes' | 'collapses' | 'fades' | 'never';

export interface LifeInfo {
  /** Vida total en años (null si nunca muere en una partida o ya es un cadáver). */
  lifeYears: number | null;
  next: { kind: MilestoneKind; inYears: number } | null;
}

/**
 * Vida de una estrella y cuánto le falta para lo siguiente (hacerse vieja, morir, explotar...),
 * con las mismas reglas que los destinos de sim/fates. Los cadáveres no tienen.
 */
export function lifeInfo(body: Body, rules: Rules): LifeInfo {
  if (body.phase === 'brown_dwarf') {
    const life = rules.stars.brownDwarfFadeMy * 1e6;
    return { lifeYears: life, next: { kind: 'fades', inYears: Math.max(0, life - body.age) } };
  }
  if (!isAliveStar(body)) return { lifeYears: null, next: null };
  const life = lifetimeMy(body.mass, rules) * 1e6;
  const left = (until: number) => Math.max(0, until - body.age);
  switch (deathKindForMass(body.mass, rules)) {
    case 'planetary_nebula':
      return body.phase === 'red_giant'
        ? { lifeYears: life, next: { kind: 'dies', inYears: left(life) } }
        : {
            lifeYears: life,
            next: { kind: 'old', inYears: left(life * rules.stars.phases.mainSequence) },
          };
    case 'supernova':
      return { lifeYears: life, next: { kind: 'explodes', inYears: left(life) } };
    case 'direct_collapse':
      return { lifeYears: life, next: { kind: 'collapses', inYears: left(life) } };
    default:
      return { lifeYears: null, next: { kind: 'never', inYears: Infinity } };
  }
}
