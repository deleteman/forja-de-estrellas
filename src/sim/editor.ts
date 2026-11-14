// Modo editor (sección 12 del GDD): colocar estrellas de la masa que se quiera y restos, y decidir
// qué elementos están ya descubiertos. Cada cosa que se coloca es una entrada de EDITOR_BODIES con
// su masa leída de rules.json; añadir otra es añadir una entrada.
import type { Rules } from '../rules/config';
import { elementByZ } from '../rules/elements';
import { remnantMass } from '../rules/stars';
import type { Body, Phase } from './bodies';
import { addStar, emit, type World } from './state';

export interface EditorBody {
  id: string;
  label: string;
  /** Nombre corto para la barra. */
  short?: string;
  icon: string;
  phase: Phase;
  mass(rules: Rules): number;
  /** Agujero negro supermasivo (centro de galaxia). */
  supermassive?: boolean;
}

/**
 * Masas de estrella que ofrece el editor: una por banda de rules.stars.bands (la media geométrica
 * de sus límites). La banda de abajo empieza en brownDwarfMinMass; la de arriba no tiene techo,
 * así que usa directCollapse, la masa de una hipergigante que se hunde sin explotar.
 */
export function editorStarMasses(rules: Rules): number[] {
  const s = rules.stars;
  let low = s.brownDwarfMinMass;
  return s.bands.map((band, i) => {
    const last = i === s.bands.length - 1;
    const mass = last ? s.directCollapse : Math.sqrt(low * band.max);
    low = band.max;
    return Math.round(mass * 1000) / 1000;
  });
}

/** Restos que se pueden colocar: los de una estrella como el Sol, una de neutrones y un agujero. */
export const EDITOR_BODIES: readonly EditorBody[] = [
  {
    id: 'white_dwarf',
    label: 'Enana blanca',
    short: 'Enana',
    icon: 'spark',
    phase: 'white_dwarf',
    // La enana que deja una estrella de la banda del Sol.
    mass: (rules) => remnantMass(editorStarMasses(rules)[2] ?? 1, rules),
  },
  {
    id: 'neutron_star',
    label: 'Estrella de neutrones',
    short: 'Neutrón',
    icon: 'radiation',
    phase: 'neutron_star',
    mass: (rules) => rules.remnants.neutronStarMass,
  },
  {
    id: 'black_hole',
    label: 'Agujero negro',
    short: 'Agujero',
    icon: 'hole',
    phase: 'black_hole',
    mass: (rules) => rules.powers.blackHoleMass,
  },
  {
    id: 'supermassive',
    label: 'Supermasivo',
    short: 'Galaxia',
    icon: 'galaxy',
    phase: 'black_hole',
    mass: (rules) => rules.supermassive.mass,
    supermassive: true,
  },
];

export function editorBodyById(id: string): EditorBody | undefined {
  return EDITOR_BODIES.find((b) => b.id === id);
}

/** Coloca una estrella nueva de `mass` soles (de secuencia principal o enana marrón). */
export function placeEditorStar(
  world: World,
  rules: Rules,
  mass: number,
  x: number,
  y: number,
): Body {
  const body = addStar(world, { mass, x, y }, rules);
  emit(world, { type: 'body_placed', id: body.id, phase: body.phase, mass, x, y });
  return body;
}

/** Coloca un resto de la paleta (enana blanca, estrella de neutrones o agujero negro). */
export function placeEditorBody(
  world: World,
  rules: Rules,
  kind: EditorBody,
  x: number,
  y: number,
): Body {
  const mass = kind.mass(rules);
  const extra = kind.supermassive ? { supermassive: true } : {};
  const body = addStar(world, { mass, x, y, phase: kind.phase, ...extra }, rules);
  emit(world, { type: 'body_placed', id: body.id, phase: body.phase, mass, x, y });
  return body;
}

/** El hidrógeno y el helio están desde el principio y no se pueden quitar. */
export function isFixedElement(z: number): boolean {
  return elementByZ(z)?.source === 'bigbang';
}

/**
 * Marca o desmarca un elemento como descubierto en el escenario. Devuelve si quedó descubierto.
 * Lo que se marca aquí no es un hallazgo del jugador: queda como «estaba desde el principio».
 */
export function toggleDiscovered(world: World, z: number): boolean {
  if (!elementByZ(z)) return false;
  if (isFixedElement(z)) return true;
  if (world.discovered[z]) {
    delete world.discovered[z];
    return false;
  }
  world.discovered[z] = { year: world.year, factory: 'bigbang', names: [] };
  return true;
}
