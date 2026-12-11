// Reglas puras de la terraformación (anexo 1 § 4): cuántas unidades de obra le faltan a cada paso
// (escalones de calor, niveles de agua, aire, elementos), cuánto dura cada una, cuántos proyectos
// lleva una civilización y si un mundo acaba habitable al terminar. Números en data/terraform.json.
import terraformJson from '../../data/terraform.json';
import type { Rules } from './config';
import { hasAir } from './moonGlow';
import { MOONS } from './moons';
import {
  isTemperate,
  normalizeBars,
  planetTemp,
  temperateRange,
  type Bars,
  type PlanetFacts,
} from './planets';
import { classifyPlanet } from './planetTypes/registry';
import { stageIndex } from './life';

export interface PersonalityTerraform {
  /** Multiplica lo que dura cada unidad (0,75: un 25 % más rápido). */
  pace?: number;
  /** Multiplica la espera desde que llega a la etapa. */
  startAfter?: number;
  /** Solo terraforma cuando ya no le queda dónde poner una colonia. */
  onlyWhenFull?: boolean;
}

export interface TerraformRules {
  /** Etapa desde la que se terraforma y desde la que lleva uno por cada `systemsPerProject`. */
  from: string;
  manyFrom: string;
  startAfterMy: number;
  /** Más caliente que esto (kelvin), nunca se elige. */
  maxK: number;
  /** Etapa de la vida propia desde la que un mundo ya no se toca (salvo bajo el hielo). */
  nativeLimit: string;
  systemsPerProject: number;
  steps: {
    temperature: { unitMy: number };
    water: { unitMy: number; icyMoonDiscount: number; minShare: number };
    air: { unitMy: number; overshoot: number };
    soil: { stepMy: number };
  };
  personalities: Record<string, PersonalityTerraform>;
  /** Catástrofes (ids de sim/catastrophes.ts) que hacen perder lo avanzado del paso en curso. */
  loseStepOn: string[];
  /** Bendecir: el paso en curso tarda esta parte de lo que le quedaba (una vez por paso). */
  god: { blessShare: number };
}

export const TERRAFORM = terraformJson as unknown as TerraformRules;

/**
 * Escalones de Calentar (+) o Enfriar (−) que llevan la temperatura a la zona templada: 0 si ya
 * lo está. Cada escalón mueve `heatStepK`; como la zona es más ancha que un escalón, siempre llega.
 */
export function heatStepsFor(tempK: number, rules: Rules): number {
  const [lo, hi] = temperateRange(rules);
  const step = rules.planets.heatStepK;
  if (step <= 0 || isTemperate(tempK, rules)) return 0;
  return tempK < lo ? Math.ceil((lo - tempK) / step) : -Math.ceil((tempK - hi) / step);
}

/** Cometas (niveles de la barra de agua, `cometWater` cada uno) hasta llegar a `minWater`. */
export function waterLevels(water: number, rules: Rules): number {
  let w = water;
  let n = 0;
  // Como cometHit: se suma y se normaliza (la barra sube algo menos que cometWater).
  while (w < rules.life.minWater && n < 100) {
    w = (w + rules.planets.cometWater) / (1 + rules.planets.cometWater);
    n++;
  }
  return n;
}

/** ¿Le falta aire? Lo mismo que mira el cielo de la superficie (`hasAir`). */
export function airShort(gases: number): boolean {
  return !hasAir(gases);
}

/** Las barras con los gases subidos hasta `airGases` × overshoot, ya normalizadas. */
export function airBars(bars: Bars, t: TerraformRules = TERRAFORM): Bars {
  const target = Math.min(0.9, MOONS.surface.airGases * t.steps.air.overshoot);
  if (bars.gases >= target) return bars;
  // g / (1 − gases + g) = target  →  g = target (1 − gases) / (1 − target)
  const g = (target * (1 - bars.gases)) / (1 - target);
  return normalizeBars({ ...bars, gases: g });
}

/** Los CHNOPS que le faltan. */
export function missingChnops(elements: readonly number[], rules: Rules): number[] {
  return rules.life.chnops.filter((z) => !elements.includes(z));
}

/** Multiplicador de duración por personalidad. */
export function terraformPace(
  personality: string | undefined,
  t: TerraformRules = TERRAFORM,
): number {
  return t.personalities[personality ?? '']?.pace ?? 1;
}

/** Años desde que llega a la etapa hasta que empieza su primer proyecto. */
export function startAfterYears(
  personality: string | undefined,
  t: TerraformRules = TERRAFORM,
): number {
  return t.startAfterMy * 1e6 * (t.personalities[personality ?? '']?.startAfter ?? 1);
}

export function onlyWhenFull(
  personality: string | undefined,
  t: TerraformRules = TERRAFORM,
): boolean {
  return t.personalities[personality ?? '']?.onlyWhenFull === true;
}

/** Lo que dura un nivel de agua con `icyMoons` lunas heladas colonizadas en el sistema (M años). */
export function waterUnitMy(icyMoons: number, t: TerraformRules = TERRAFORM): number {
  const w = t.steps.water;
  return w.unitMy * Math.max(w.minShare, 1 - w.icyMoonDiscount * icyMoons);
}

/** Lo que dura traer cada elemento que falta (el paso entero dura `stepMy`, M años). */
export function soilUnitMy(parts: number, t: TerraformRules = TERRAFORM): number {
  return t.steps.soil.stepMy / Math.max(1, parts);
}

/** Años y años por unidad tras Bendecir: lo que queda del paso se queda en `blessShare`. */
export function blessedTiming(
  years: number,
  unitYears: number,
  t: TerraformRules = TERRAFORM,
): { years: number; unitYears: number } {
  const k = t.god.blessShare;
  return { years: years * k, unitYears: unitYears * k };
}

/** Proyectos a la vez: uno desde `from`; desde `manyFrom`, uno por cada `systemsPerProject`. */
export function projectSlots(
  stage: number,
  systems: number,
  rules: Rules,
  t: TerraformRules = TERRAFORM,
): number {
  if (stage < stageIndex(t.from, rules)) return 0;
  if (stage < stageIndex(t.manyFrom, rules)) return 1;
  return Math.max(1, Math.floor(systems / t.systemsPerProject));
}

/** ¿Demasiado caliente para elegirlo (lava por encima de `maxK`)? */
export function tooHotToTerraform(tempK: number, t: TerraformRules = TERRAFORM): boolean {
  return tempK > t.maxK;
}

/**
 * El tipo que tendrá al acabar las obras de temperatura, agua y aire (los elementos no cambian el
 * tipo). Sirve para no elegir mundos que nunca serían habitables (hierro, carbono, la luna de un
 * planeta rocoso...).
 */
export function terraformedType(f: PlanetFacts, rules: Rules): string {
  const heat = f.heat + heatStepsFor(planetTemp(f, rules), rules);
  let bars = f.bars;
  for (let n = waterLevels(bars.water, rules); n > 0; n--) {
    bars = normalizeBars({ ...bars, water: bars.water + rules.planets.cometWater });
  }
  if (airShort(bars.gases)) bars = airBars(bars);
  return classifyPlanet({ ...f, heat, bars }, rules);
}

/** ¿Acabará habitable (un tipo de `life.types`)? */
export function endsHabitable(f: PlanetFacts, rules: Rules): boolean {
  return rules.life.types.includes(terraformedType(f, rules));
}
