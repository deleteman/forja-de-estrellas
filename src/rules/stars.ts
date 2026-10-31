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

/** Masa mínima para encender una estrella (la ley de la gravedad la divide). */
export function ignitionMass(rules: Rules): number {
  return rules.stars.ignitionMass / rules.laws.gravity;
}

/** Vida de la estrella en millones de años: T = lifetimeBase · M ^ lifetimeExponent. */
export function lifetimeMy(mass: number, rules: Rules): number {
  const s = rules.stars;
  return (s.lifetimeBase * Math.pow(mass, s.lifetimeExponent)) / rules.laws.starPace;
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

export function remnantForMass(mass: number, rules: Rules): Remnant {
  return REMNANT_BY_TYPE[starTypeForMass(mass, rules.stars.bands)] ?? 'none';
}

export function deathKindForMass(mass: number, rules: Rules): DeathKind {
  const remnant = remnantForMass(mass, rules);
  if (remnant === 'none' || remnant === 'fades') return remnant;
  if (remnant === 'white_dwarf') return 'planetary_nebula';
  if (remnant === 'black_hole' && mass >= rules.stars.directCollapse) return 'direct_collapse';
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
