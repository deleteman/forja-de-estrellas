// Reglas puras de los choques entre planetas: la fuerza del golpe y qué sale de cada combinación
// (tabla de combos, como la de los choques de estrellas). Un resultado nuevo es una entrada más
// en IMPACT_COMBOS y su efecto en sim/impacts.ts.
import type { Rules } from './config';
import type { PlanetClass } from './planets';

export type ImpactLevel = 'soft' | 'medium' | 'hard' | 'brutal';

/** Lo que importa de cada planeta para decidir el resultado. */
export interface ImpactBody {
  cls: PlanetClass;
  type: string;
}

/** Fuerza del golpe: cuánto se ha lanzado el planeta (en escala logarítmica de distancias). */
export function impactForce(fromAU: number, toAU: number): number {
  if (!(fromAU > 0) || !(toAU > 0)) return 0;
  return Math.abs(Math.log(toAU / fromAU));
}

export function impactLevel(force: number, rules: Rules): ImpactLevel {
  const r = rules.planets.impacts;
  if (force >= r.brutalMin) return 'brutal';
  if (force >= r.hardMin) return 'hard';
  return force <= r.softMax ? 'soft' : 'medium';
}

export interface ImpactCombo {
  /** Resultado (y efecto en sim/impacts.ts). */
  id: string;
  /** `striker` es el planeta lanzado y `target` el que recibe el golpe; `graze`, si el golpe
   * es rasante (lo tira quien llama con grazeChance). */
  match(striker: ImpactBody, target: ImpactBody, level: ImpactLevel, graze: boolean): boolean;
}

const rocky = (b: ImpactBody) => b.cls === 'rocky';
const giant = (b: ImpactBody) => b.cls === 'giant';

/** En orden: el primero que encaja decide. El último encaja siempre. */
export const IMPACT_COMBOS: readonly ImpactCombo[] = [
  // Brutal y rasante: el más pequeño sale despedido y se convierte en planeta errante.
  { id: 'eject', match: (_s, _t, l, graze) => graze && l === 'brutal' },
  // Dos rocosos a lo bestia: se rompen y queda un cinturón de asteroides.
  { id: 'belt', match: (s, t, l) => rocky(s) && rocky(t) && l === 'brutal' },
  // Una bola de nieve trae su hielo a un rocoso: como varios cometas a la vez.
  {
    id: 'water',
    match: (s, t) => s.type === 'snowball' && rocky(t) && t.type !== 'snowball',
  },
  // Fuerte: el golpe arranca la roca y deja un planeta de hierro (como se cree de Mercurio).
  {
    id: 'strip',
    match: (s, t, l) => rocky(s) && rocky(t) && l === 'hard' && t.type !== 'iron',
  },
  // Suave: se juntan en un planeta más grande.
  { id: 'merge', match: (s, t, l) => rocky(s) && rocky(t) && l === 'soft' },
  // Medio: sale una luna y el planeta queda fundido (océano de magma), como la Tierra con Tea.
  { id: 'moon', match: (s, t) => rocky(s) && rocky(t) },
  // Dos gigantes a lo bestia: tanto gas junto se enciende a medias, una enana marrón.
  { id: 'brown_dwarf', match: (s, t, l) => giant(s) && giant(t) && l === 'brutal' },
  // Dos gigantes: se juntan en un gigante mayor.
  { id: 'giant_merge', match: (s, t) => giant(s) && giant(t) },
  // Un rocoso lanzado con fuerza contra un gigante se rompe en anillos.
  { id: 'rings', match: (s, t, l) => rocky(s) && giant(t) && l === 'brutal' },
  // En el resto (con algún gigante), el gigante se lo traga.
  { id: 'swallow', match: () => true },
];

export function chooseImpact(
  striker: ImpactBody,
  target: ImpactBody,
  level: ImpactLevel,
  graze = false,
): string {
  return IMPACT_COMBOS.find((c) => c.match(striker, target, level, graze))!.id;
}

/** Kelvin que le quedan a un océano de magma `yearsSince` años después del golpe. */
export function magmaHeat(yearsSince: number, rules: Rules): number {
  const r = rules.planets.impacts;
  const span = r.magmaMy * 1e6;
  if (yearsSince < 0 || span <= 0 || yearsSince >= span) return 0;
  return r.magmaK * (1 - yearsSince / span);
}
