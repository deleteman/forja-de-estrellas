// Reglas puras de los planetas (sección 6 del GDD): brillo, zona templada, línea de hielo,
// temperatura, cuántos planetas salen, dónde y de qué están hechos. El tipo de planeta lo decide
// la tabla de estrategias de rules/planetTypes.
import type { Rules } from './config';
import { CARBON, GROUP_COUNT, IRON } from './groups';

/** Rocoso (se forma dentro de la línea de hielo) o gigante (fuera, si hay gas de sobra). */
export type PlanetClass = 'rocky' | 'giant';

/** Las cinco barras de la ficha, en fracciones que suman 1. */
export interface Bars {
  iron: number;
  rock: number;
  water: number;
  gases: number;
  carbon: number;
}

export const BAR_KEYS: readonly (keyof Bars)[] = ['iron', 'rock', 'water', 'gases', 'carbon'];

/** Brillo en secuencia principal: L = M ^ luminosityExponent (× la ley de la fusión). */
export function luminosityForMass(mass: number, rules: Rules): number {
  return Math.pow(Math.max(mass, 0), rules.planets.luminosityExponent) * rules.laws.fusion;
}

/** Lo que lleva enfriándose una enana blanca, de 0 (recién nacida) a 1 (fría del todo). */
export function coolingProgress(coolYears: number, rules: Rules): number {
  const c = rules.remnants.whiteDwarfCooling;
  return Math.min(1, Math.max(0, coolYears / (c.coolMy * 1e6)));
}

/**
 * Brillo de una enana blanca que lleva `coolYears` enfriándose: de startL a endL en escala
 * logarítmica (al principio se apaga deprisa a ojos de sus planetas; al final casi no cambia).
 */
export function whiteDwarfLuminosity(coolYears: number, rules: Rules): number {
  const c = rules.remnants.whiteDwarfCooling;
  return c.startL * Math.pow(c.endL / c.startL, coolingProgress(coolYears, rules));
}

/**
 * Brillo según la fase: la gigante roja lo multiplica, la enana blanca se enfría con los años de
 * su fase (`phaseYears`) y los demás cadáveres no brillan.
 */
export function luminosityForPhase(
  phase: string,
  mass: number,
  rules: Rules,
  phaseYears = 0,
): number {
  const p = rules.planets;
  switch (phase) {
    case 'red_giant':
    case 'nebula':
      return luminosityForMass(mass, rules) * p.redGiantBrightness;
    case 'white_dwarf':
      return whiteDwarfLuminosity(phaseYears, rules);
    case 'neutron_star':
    case 'black_hole':
      return p.remnantLuminosity;
    default:
      return luminosityForMass(mass, rules);
  }
}

/** Zona templada en UA: [habitable[0] × √L, habitable[1] × √L]. */
export function habitableZone(luminosity: number, rules: Rules): [number, number] {
  const s = Math.sqrt(luminosity);
  return [(rules.planets.habitable[0] ?? 0) * s, (rules.planets.habitable[1] ?? 0) * s];
}

/** Línea de hielo en UA. */
export function iceLineAU(luminosity: number, rules: Rules): number {
  return rules.planets.iceLine * Math.sqrt(luminosity);
}

/** Temperatura de equilibrio en kelvin: T = equilibriumK × L ^ 0,25 / √d. */
export function equilibriumTemp(luminosity: number, distanceAU: number, rules: Rules): number {
  if (distanceAU <= 0) return Infinity;
  return (
    (rules.planets.equilibriumK * Math.pow(Math.max(luminosity, 0), 0.25)) / Math.sqrt(distanceAU)
  );
}

/**
 * Temperaturas de la zona templada. Como T solo depende de d / √L, la zona en distancia equivale
 * a una franja fija de temperaturas; así los escalones de Calentar y enfriar también cuentan.
 */
export function temperateRange(rules: Rules): [number, number] {
  const [inner, outer] = rules.planets.habitable as [number, number];
  const k = rules.planets.equilibriumK;
  return [k / Math.sqrt(outer), k / Math.sqrt(inner)];
}

export function isTemperate(tempK: number, rules: Rules): boolean {
  const [lo, hi] = temperateRange(rules);
  return tempK >= lo && tempK <= hi;
}

/**
 * Cuántos planetas salen: 0 por debajo de minMetallicity; si no, crece con la metalicidad hasta
 * fullMetallicity y es menor en estrellas de menos de 1 sol. Al menos 1, como mucho maxCount.
 */
export function planetCount(metallicity: number, starMass: number, rules: Rules): number {
  const p = rules.planets;
  if (metallicity < p.minMetallicity) return 0;
  const byMetal = Math.min(1, metallicity / p.fullMetallicity);
  const byMass = Math.min(1, Math.pow(Math.max(starMass, 0), p.countMassExponent));
  return Math.max(1, Math.min(p.maxCount, Math.round(p.maxCount * byMetal * byMass)));
}

/** Las maxCount órbitas posibles, en progresión geométrica de innerAU a outerAU, × √L. */
export function orbitSlots(luminosity: number, rules: Rules): number[] {
  const p = rules.planets;
  const s = Math.sqrt(luminosity);
  const n = p.maxCount;
  if (n <= 1) return [p.innerAU * s];
  const ratio = Math.pow(p.outerAU / p.innerAU, 1 / (n - 1));
  return Array.from({ length: n }, (_, i) => p.innerAU * Math.pow(ratio, i) * s);
}

/**
 * Qué se forma a esa distancia: dentro de la línea de hielo, rocosos; fuera, gigantes si la
 * estrella tiene gas de sobra (masa de al menos giantMinMass) y si no, rocosos helados.
 */
export function planetClassAt(
  distanceAU: number,
  luminosity: number,
  starMass: number,
  rules: Rules,
): PlanetClass {
  if (distanceAU < iceLineAU(luminosity, rules)) return 'rocky';
  return starMass >= rules.planets.giantMinMass ? 'giant' : 'rocky';
}

/** Normaliza las barras para que sumen 1 (todo a 0 si no hay nada). */
export function normalizeBars(b: Bars): Bars {
  const total = BAR_KEYS.reduce((s, k) => s + b[k], 0);
  if (total <= 0) return { iron: 0, rock: 0, water: 0, gases: 0, carbon: 0 };
  return {
    iron: b.iron / total,
    rock: b.rock / total,
    water: b.water / total,
    gases: b.gases / total,
    carbon: b.carbon / total,
  };
}

/**
 * Las cinco barras a partir del gas del que nació la estrella:
 * hierro = marca de hierro + cobalto–estaño + pesados; roca = resto del neón–hierro + ligeros;
 * carbono = marca de carbono; agua = el resto del CNO (oxígeno); gases = hidrógeno + helio.
 * Un rocoso apenas retiene gases (rockyGasRetention).
 */
export function barsFromComposition(comp: number[], cls: PlanetClass, rules: Rules): Bars {
  const at = (g: number) => Math.max(0, comp[g] ?? 0);
  const cno = at(3);
  const neFe = at(4);
  const carbon = Math.min(cno, at(CARBON));
  const iron = Math.min(neFe, at(IRON));
  const gases = (at(0) + at(1)) * (cls === 'rocky' ? rules.planets.rockyGasRetention : 1);
  return normalizeBars({
    iron: iron + at(5) + at(6) + at(7),
    rock: neFe - iron + at(2),
    water: cno - carbon,
    gases,
    carbon,
  });
}

/**
 * Grupos presentes en el planeta (índices de GROUPS). Hidrógeno y helio siempre que haya algo;
 * los demás si son al menos elementPresence de los metales.
 */
export function presentGroups(comp: number[], rules: Rules): number[] {
  let metals = 0;
  for (let g = 2; g < GROUP_COUNT; g++) metals += Math.max(0, comp[g] ?? 0);
  const out: number[] = [];
  for (let g = 0; g < GROUP_COUNT; g++) {
    const v = Math.max(0, comp[g] ?? 0);
    if (v <= 0) continue;
    if (g < 2 || (metals > 0 && v / metals >= rules.planets.elementPresence)) out.push(g);
  }
  return out;
}

/** Lo que hace falta saber de un planeta para decidir su tipo. */
export interface PlanetFacts {
  cls: PlanetClass;
  distanceAU: number;
  /** Brillo actual de la estrella (cambia con la fase). */
  luminosity: number;
  /** Brillo con que nació la estrella (decide si un gigante es de gas o de hielo). */
  baseLuminosity: number;
  /** Escalones de Calentar (+) y enfriar (−). */
  heat: number;
  /** Kelvin de más por un océano de magma tras un choque (0 si no lo hay). */
  impactHeatK?: number;
  /** Clima en grados (fase 9, rules/climate.ts): se suma tal cual (un grado = un kelvin). */
  climateC?: number;
  bars: Bars;
}

/** Temperatura media del planeta en kelvin, con los escalones de calor. */
export function planetTemp(f: PlanetFacts, rules: Rules): number {
  const t =
    equilibriumTemp(f.luminosity, f.distanceAU, rules) +
    f.heat * rules.planets.heatStepK +
    (f.impactHeatK ?? 0) +
    (f.climateC ?? 0);
  return Math.max(0, t);
}

// --- Formación: el azar de cada sistema. Funciones puras; los números al azar (0..1) los pone
// quien llama, con el generador del mundo.

/** Factor por el que se estira el sistema entero: de scaleMin a scaleMax. */
export function systemScale(roll: number, rules: Rules): number {
  const f = rules.planets.formation;
  return f.scaleMin + (f.scaleMax - f.scaleMin) * roll;
}

/** Planetas de más o de menos (± countJitter), entre 1 y maxCount. */
export function jitterCount(count: number, roll: number, rules: Rules): number {
  if (count <= 0) return 0;
  const j = rules.planets.formation.countJitter;
  const n = count + Math.round(j * (roll * 2 - 1));
  return Math.max(1, Math.min(rules.planets.maxCount, n));
}

/**
 * La clase con que nace: a veces un gigante migra hacia dentro (hotGiantChance, si la estrella
 * puede tener gigantes) o un rocoso helado se forma fuera (rockyBeyondIceChance).
 */
export function formationClass(
  base: PlanetClass,
  canGiant: boolean,
  roll: number,
  rules: Rules,
): PlanetClass {
  const f = rules.planets.formation;
  if (base === 'rocky') return canGiant && roll < f.hotGiantChance ? 'giant' : 'rocky';
  return roll < f.rockyBeyondIceChance ? 'rocky' : 'giant';
}

/** Cada barra × (1 ± barJitter), y vuelta a sumar 1. `rolls` lleva un número por barra. */
export function jitterBars(bars: Bars, rolls: readonly number[], rules: Rules): Bars {
  const j = rules.planets.formation.barJitter;
  const out = { ...bars };
  BAR_KEYS.forEach((k, i) => {
    out[k] = bars[k] * Math.max(0, 1 + j * ((rolls[i] ?? 0.5) * 2 - 1));
  });
  return normalizeBars(out);
}

/** Lunas al nacer: de 0 a moons[clase], con las pocas más probables (roll²). */
export function initialMoons(cls: PlanetClass, roll: number, rules: Rules): number {
  const max = rules.planets.formation.moons[cls];
  return Math.min(max, Math.floor(roll * roll * (max + 1)));
}

/** ¿Nace con anillos? */
export function initialRings(cls: PlanetClass, roll: number, rules: Rules): boolean {
  return roll < rules.planets.formation.rings[cls];
}
