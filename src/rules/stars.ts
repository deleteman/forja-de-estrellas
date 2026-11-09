// Reglas puras de las estrellas: tipo por masa, vida, destino y tamaño.
import type { Rules, StarBand } from './config';

export type StarType = string;

/**
 * Tipo de estrella según las bandas de rules.json. Cada banda cubre [máximo anterior, max):
 * 0,08 exactos ya es enana roja, 0,0799 es enana marrón.
 */
export function starTypeForMass(mass: number, bands: StarBand[]): StarType {
  for (const band of bands) {
    if (mass < band.max) return band.type;
  }
  const last = bands[bands.length - 1];
  if (!last) throw new Error('rules.stars.bands está vacío');
  return last.type;
}

/**
 * Masa con la que se comporta una estrella según la ley de la gravedad: al doble, una estrella
 * de 0,04 soles aprieta su núcleo como una de 0,08 (y se enciende).
 */
export function effectiveMass(mass: number, rules: Rules): number {
  return mass * rules.laws.gravity;
}

/**
 * Tipo de una estrella con las leyes: las bandas se aplican a la masa efectiva y, con la fusión
 * a cero, nada se enciende (todo se queda en enana marrón).
 */
export function starTypeFor(mass: number, rules: Rules): StarType {
  if (rules.laws.fusion <= 0) return 'brown_dwarf';
  return starTypeForMass(effectiveMass(mass, rules), rules.stars.bands);
}

/** Masa mínima para encender una estrella (la gravedad la divide; sin fusión no hay ninguna). */
export function ignitionMass(rules: Rules): number {
  if (rules.laws.fusion <= 0) return Infinity;
  return rules.stars.ignitionMass / rules.laws.gravity;
}

/**
 * Vida de la estrella en millones de años: T = lifetimeBase · M ^ lifetimeExponent, dividida por
 * la gravedad (aprieta y quema antes) y por el ritmo de las estrellas.
 */
export function lifetimeMy(mass: number, rules: Rules): number {
  const s = rules.stars;
  const pace = rules.laws.starPace * rules.laws.gravity;
  return (s.lifetimeBase * Math.pow(mass, s.lifetimeExponent)) / pace;
}

/** Qué queda cuando muere: nada que muera, se apaga, o uno de los tres cadáveres. */
export type Remnant = 'none' | 'fades' | 'white_dwarf' | 'neutron_star' | 'black_hole';

/** Cómo muere: nebulosa planetaria, supernova o colapso directo (sin explosión). */
export type DeathKind = 'none' | 'fades' | 'planetary_nebula' | 'supernova' | 'direct_collapse';

/** Destino de cada tipo de estrella (sección 3 del GDD). Un tipo nuevo es una línea más. */
const REMNANT_BY_TYPE: Record<string, Remnant> = {
  brown_dwarf: 'fades',
  red_dwarf: 'none',
  sunlike: 'white_dwarf',
  white: 'white_dwarf',
  blue_giant: 'neutron_star',
  hypergiant: 'black_hole',
};

/** El destino sigue a la masa efectiva (la fusión no cuenta: una estrella ya encendida muere igual). */
export function remnantForMass(mass: number, rules: Rules): Remnant {
  return REMNANT_BY_TYPE[starTypeForMass(effectiveMass(mass, rules), rules.stars.bands)] ?? 'none';
}

export function deathKindForMass(mass: number, rules: Rules): DeathKind {
  const remnant = remnantForMass(mass, rules);
  if (remnant === 'none' || remnant === 'fades') return remnant;
  if (remnant === 'white_dwarf') return 'planetary_nebula';
  if (remnant === 'black_hole' && effectiveMass(mass, rules) >= rules.stars.directCollapse) {
    return 'direct_collapse';
  }
  return 'supernova';
}

/** Masa del cadáver que deja una estrella de esta masa. */
export function remnantMass(mass: number, rules: Rules): number {
  const r = rules.remnants;
  switch (remnantForMass(mass, rules)) {
    case 'white_dwarf':
      return Math.min(r.whiteDwarf.max, r.whiteDwarf.base + r.whiteDwarf.perSolar * mass);
    case 'neutron_star':
      return r.neutronStarMass;
    case 'black_hole':
      return (
        mass *
        (deathKindForMass(mass, rules) === 'direct_collapse'
          ? r.directCollapseFraction
          : r.blackHoleFraction)
      );
    default:
      return mass;
  }
}

/** Píxeles (sin zoom) que ocupa una celda del mapa: 96 × 64 celdas llenan 384 × 256. */
export const CELL_PX = 4;

/** Radio en celdas: radiusBase × masa^radiusExponent píxeles, con tope en radiusMax píxeles. */
export function starRadius(mass: number, rules: Rules): number {
  const s = rules.stars;
  const px = Math.min(s.radiusMax, s.radiusBase * Math.pow(Math.max(mass, 0), s.radiusExponent));
  return Math.max(0.5, px) / CELL_PX;
}
