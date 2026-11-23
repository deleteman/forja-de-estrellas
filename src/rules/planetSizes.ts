// Tamaños de planeta (fase 9, pedido del diseñador del 13 nov). Puro: la masa sale del disco
// (masa de la estrella, metalicidad, distancia a la línea de hielo y un azar con semilla propia),
// el radio de una relación masa-radio y la categoría (rocoso pequeño, tamaño Tierra, supertierra,
// mini-Neptuno, gigante) de la tabla `planets.sizes.categories` de rules.json, con sus efectos
// declarados ahí (pierde agua y aire, retiene agua, población, trampa de la supertierra).
import type { Rules, SizeCategory, SizeMassRules, SizePxRules } from './config';
import { hashSeed, seededRandom } from './names';
import { normalizeBars, type Bars, type PlanetClass } from './planets';

/** Lo que hace falta para la masa de un planeta al nacer. */
export interface MassInput {
  cls: PlanetClass;
  starMass: number;
  metallicity: number;
  /** Distancia a la estrella / línea de hielo (las dos escalan con √L). */
  iceRatio: number;
  /** Azar 0..1. */
  roll: number;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Azar propio de cada planeta: no mueve el del mundo (sale de su id y su año de nacimiento). */
export function sizeRoll(planetId: number, bornYear: number, rules: Rules): number {
  return seededRandom(hashSeed(rules.planets.sizes.seedSalt, planetId, bornYear))();
}

function massRules(cls: PlanetClass, rules: Rules): SizeMassRules {
  return rules.planets.sizes[cls];
}

/** Masa en Tierras al formarse. */
export function formationMass(input: MassInput, rules: Rules): number {
  const s = rules.planets.sizes;
  const m = massRules(input.cls, rules);
  const [metalLo, metalHi] = s.metalLimits as [number, number];
  const metal = clamp(Math.max(input.metallicity, 0) / s.solarMetallicity, metalLo, metalHi);
  const ratio = clamp(input.iceRatio, m.minRatio, m.maxRatio);
  const mass =
    m.baseMass *
    Math.pow(Math.max(input.starMass, 0.01), m.starExponent) *
    Math.pow(metal, m.metalExponent) *
    Math.pow(ratio, m.distanceExponent) *
    Math.exp(s.spread * (input.roll * 2 - 1));
  return clamp(mass, m.min, m.max);
}

/**
 * Masa de un planeta de antes de tener masa (no se guarda): estrella deducida de su brillo al
 * nacer, metalicidad solar y la distancia típica de su clase (`legacyRatio`).
 */
export function legacyMass(
  cls: PlanetClass,
  baseLuminosity: number,
  roll: number,
  rules: Rules,
): number {
  const starMass = Math.pow(Math.max(baseLuminosity, 1e-6), 1 / rules.planets.luminosityExponent);
  return formationMass(
    {
      cls,
      starMass,
      metallicity: rules.planets.sizes.solarMetallicity,
      iceRatio: massRules(cls, rules).legacyRatio,
      roll,
    },
    rules,
  );
}

/** Radio en Tierras. */
export function planetRadius(cls: PlanetClass, mass: number, rules: Rules): number {
  const r = rules.planets.sizes.radius;
  const m = Math.max(mass, 0);
  if (cls === 'rocky') return Math.pow(m, r.rockyExponent);
  return Math.min(r.giantMax, r.giantCoef * Math.pow(m, r.giantExponent));
}

/** Píxeles de radio en la vista de sistema: escala logarítmica entre los topes de su clase. */
export function radiusPx(cls: PlanetClass, mass: number, rules: Rules): number {
  const p: SizePxRules = rules.planets.sizes.px[cls];
  const r = planetRadius(cls, mass, rules);
  const t = clamp(Math.log(r / p.minRadius) / Math.log(p.maxRadius / p.minRadius), 0, 1);
  return Math.round(p.minPx + (p.maxPx - p.minPx) * t);
}

/** La categoría: la primera de su clase cuya masa máxima no se pasa (o la última de su clase). */
export function sizeCategory(cls: PlanetClass, mass: number, rules: Rules): SizeCategory {
  const list = rules.planets.sizes.categories.filter((c) => c.cls === cls);
  const found = list.find((c) => c.maxMass === null || mass <= c.maxMass);
  return found ?? list[list.length - 1] ?? rules.planets.sizes.categories[0]!;
}

/** Agua al nacer: las que retienen más (supertierras) la multiplican. */
export function bornWater(bars: Bars, category: SizeCategory): Bars {
  const keep = category.waterKeep ?? 1;
  if (keep === 1) return bars;
  return normalizeBars({ ...bars, water: bars.water * keep });
}

/** Lo que queda tras `years` perdiendo agua y aire (los pequeños); sin cambio si no pierde. */
export function loseVolatiles(bars: Bars, category: SizeCategory, years: number): Bars {
  const rate = category.loseVolatilesPerMy ?? 0;
  if (rate <= 0 || years <= 0) return bars;
  const keep = Math.pow(1 - Math.min(rate, 1), years / 1e6);
  return normalizeBars({ ...bars, water: bars.water * keep, gases: bars.gases * keep });
}

/** Cuánto más dura la etapa de antes de llegar a `nextStage` en un planeta de esa categoría. */
export function stageTimeFactor(category: SizeCategory, nextStage: string | undefined): number {
  return (nextStage && category.stageTime?.[nextStage]) || 1;
}

/** Población por ciudad × este factor. */
export function popFactor(category: SizeCategory): number {
  return category.popFactor ?? 1;
}

/** «4,2 Tierras», «0,31 Tierras», «318 Tierras». */
export function massText(mass: number): string {
  const digits = mass < 1 ? 2 : mass < 10 ? 1 : 0;
  const n = mass.toFixed(digits).replace('.', ',');
  return `${n} ${n === '1,0' ? 'Tierra' : 'Tierras'}`;
}
