// Reglas puras de la vida (sección 7 del GDD): las cinco condiciones, el contador de estabilidad,
// los elementos que pide cada etapa y qué elemento sintético toca fabricar. Nada aquí guarda estado.
import type { Requirement, Rules, StageRules } from './config';
import { ELEMENTS } from './elements';
import { MOONS, type MoonRules } from './moons';

/** Lo que hace falta saber de un planeta y su estrella para decidir si puede tener vida. */
export interface LifeFacts {
  planetType: string;
  /** Está en la zona templada (con su temperatura actual). */
  temperate: boolean;
  /** Barra de agua (fracción). */
  water: number;
  /** Elementos presentes en el planeta. */
  elements: readonly number[];
  /** La estrella sigue viva (no es un cadáver). */
  starAlive: boolean;
  starType: string;
  /** Años de vida que le quedan a la estrella (Infinity si no muere en una partida). */
  starLifeLeftYears: number;
  distanceAU: number;
  /** Edad de la estrella en años (las enanas rojas se calman con la edad); sin poner, joven. */
  starAge?: number;
  /** Hubo una catástrofe (supernova cercana, rayos gamma...) desde la última comprobación. */
  catastrophe: boolean;
}

export const CONDITIONS = ['habitable', 'water', 'chnops', 'quietStar', 'noCatastrophe'] as const;
export type ConditionId = (typeof CONDITIONS)[number];

/**
 * Actividad de una estrella con fogonazos según su edad: 1 de joven (hasta youngMy) y luego la
 * mitad cada calmHalfMy. Las enanas rojas se calman con los años.
 */
export function flareActivity(ageYears: number, rules: Rules): number {
  const f = rules.stars.flare;
  const extra = Math.max(0, ageYears / 1e6 - f.youngMy);
  return f.calmHalfMy > 0 ? Math.pow(0.5, extra / f.calmHalfMy) : 1;
}

/** Las cinco condiciones, una a una. */
export function lifeConditions(f: LifeFacts, rules: Rules): Record<ConditionId, boolean> {
  const l = rules.life;
  const flares =
    l.flareStarTypes.includes(f.starType) &&
    f.distanceAU <= rules.stars.flare.radiusAU &&
    flareActivity(f.starAge ?? 0, rules) > rules.stars.flare.quietBelow;
  return {
    habitable: l.types.includes(f.planetType) && f.temperate,
    water: f.water >= l.minWater,
    chnops: l.chnops.every((z) => f.elements.includes(z)),
    quietStar: f.starAlive && f.starLifeLeftYears >= l.minStarLifeLeftMy * 1e6 && !flares,
    noCatastrophe: !f.catastrophe,
  };
}

export function meetsAll(f: LifeFacts, rules: Rules): boolean {
  const c = lifeConditions(f, rules);
  return CONDITIONS.every((id) => c[id]);
}

/**
 * Años de juego que duran `my` millones de años de vida, con la ley «Facilidad de la vida»:
 * a 2 todo va el doble de rápido; a 0 no llega nunca (Infinity).
 */
export function lifeYears(my: number, rules: Rules): number {
  const ease = rules.laws.lifeEase;
  return ease > 0 ? (my * 1e6) / ease : Infinity;
}

/** Contador de estabilidad: suma si se cumplen las condiciones; si no, vuelve a cero. */
export function stabilityAfter(previous: number, ok: boolean, years: number): number {
  return ok ? previous + years : 0;
}

/**
 * ¿Ha estado el planeta estable el tiempo suficiente para que aparezca la vida? Con dos soles
 * (`circumbinary`) el clima es más inestable y hace falta multiples.circumbinaryLifePace veces más.
 */
export function lifeIsDue(stableYears: number, rules: Rules, circumbinary = false): boolean {
  const pace = circumbinary ? rules.multiples.circumbinaryLifePace : 1;
  return stableYears >= lifeYears(rules.life.stableMy * pace, rules);
}

// ——— Elementos que pide una etapa ———

export function requirementMet(req: Requirement | undefined, elements: readonly number[]): boolean {
  if (req === undefined) return true;
  if (typeof req === 'number') return elements.includes(req);
  if ('all' in req) return req.all.every((r) => requirementMet(r, elements));
  return req.any.length === 0 || req.any.some((r) => requirementMet(r, elements));
}

/**
 * Lo mínimo que falta para cumplir el requisito: en «alguno», la opción a la que le faltan menos
 * elementos (la primera si empatan). Vacío si ya se cumple.
 */
export function missingElements(
  req: Requirement | undefined,
  elements: readonly number[],
): number[] {
  if (req === undefined) return [];
  if (typeof req === 'number') return elements.includes(req) ? [] : [req];
  if ('all' in req) return [...new Set(req.all.flatMap((r) => missingElements(r, elements)))];
  let best: number[] | null = null;
  for (const r of req.any) {
    const m = missingElements(r, elements);
    if (best === null || m.length < best.length) best = m;
    if (m.length === 0) break;
  }
  return best ?? [];
}

export function stageIndex(id: string, rules: Rules): number {
  return rules.life.stages.findIndex((s) => s.id === id);
}

export function stageAt(index: number, rules: Rules): StageRules | undefined {
  return rules.life.stages[index];
}

/** Etapa más alta posible: con el interruptor de civilizaciones apagado, la vida no pasa de animales. */
export function maxStageIndex(rules: Rules): number {
  const last = rules.life.stages.length - 1;
  if (rules.laws.civilizations) return last;
  return Math.min(last, Math.max(0, stageIndex(rules.life.civFrom, rules) - 1));
}

/** Por qué no puede pasar de etapa todavía. */
export interface Advance {
  /** Ya ha pasado el tiempo de la etapa actual. */
  ready: boolean;
  /** Puede entrar en la siguiente ahora mismo. */
  ok: boolean;
  /** Elementos que le faltan para la siguiente (para «atascada: falta uranio»). */
  missing: number[];
  /** Le falta tiempo de estabilidad (la etapa siguiente pide stableMy). */
  needsStability: boolean;
  /** Sistemas que le faltan para la siguiente (la etapa pide minSystems); 0 si no. */
  missingSystems: number;
}

/**
 * ¿Puede pasar de la etapa `index` a la siguiente? Hace falta haber cumplido la duración de la
 * actual, tener los elementos de la siguiente y, si los pide, la estabilidad y los sistemas
 * (`systems`: los de la civilización; la vida sin civilización no tiene).
 */
export function checkAdvance(
  index: number,
  stageYears: number,
  stableYears: number,
  elements: readonly number[],
  rules: Rules,
  systems = 0,
  /** Cuánto más dura la etapa actual antes de llegar a cada etapa (trampa de la supertierra). */
  stageTime?: Readonly<Record<string, number>>,
): Advance {
  const current = stageAt(index, rules);
  const next = index < maxStageIndex(rules) ? stageAt(index + 1, rules) : undefined;
  if (!current || !next || current.durationMy === null) {
    return { ready: false, ok: false, missing: [], needsStability: false, missingSystems: 0 };
  }
  const slow = stageTime?.[next.id] ?? 1;
  const ready = stageYears >= lifeYears(current.durationMy, rules) * slow;
  const missing = missingElements(next.requires, elements);
  const needsStability =
    next.stableMy !== undefined && stableYears < lifeYears(next.stableMy, rules);
  const missingSystems = Math.max(0, (next.minSystems ?? 0) - systems);
  const ok = ready && missing.length === 0 && !needsStability && missingSystems === 0;
  return { ready, ok, missing, needsStability, missingSystems };
}

/** Elementos que fabrica cada laboratorio (por su `source` en elements.json), en orden. */
export function labElements(lab: string): number[] {
  return ELEMENTS.filter((e) => e.source === lab).map((e) => e.z);
}

/**
 * Siguiente elemento sintético para una civilización en la etapa `index`: el más bajo que aún no
 * exista entre los laboratorios de su etapa y las anteriores. Null si no tiene laboratorio o ya
 * los tiene todos.
 */
export function nextLabElement(
  index: number,
  discovered: (z: number) => boolean,
  rules: Rules,
): number | null {
  if (!stageAt(index, rules)?.lab) return null;
  for (const stage of rules.life.stages.slice(0, index + 1)) {
    if (!stage.lab) continue;
    const z = labElements(stage.lab).find((e) => !discovered(e));
    if (z !== undefined) return z;
  }
  return null;
}

// ——— Vida bajo el hielo (fase 10, anexo 1 § 2) ———

/** Tipo de luna con océano bajo el hielo (rules/planetTypes/underIceOcean.ts). */
export const UNDER_ICE_TYPE = 'under_ice_ocean';

/**
 * Las condiciones bajo el hielo: el calor viene de la marea (no hace falta zona templada ni
 * estrella tranquila) y el agua está asegurada; solo piden su océano y CHNOPS.
 */
export function underIceConditions(
  f: { planetType: string; elements: readonly number[] },
  rules: Rules,
): { ocean: boolean; chnops: boolean } {
  return {
    ocean: f.planetType === UNDER_ICE_TYPE,
    chnops: rules.life.chnops.every((z) => f.elements.includes(z)),
  };
}

export function underIceMeets(
  f: { planetType: string; elements: readonly number[] },
  rules: Rules,
): boolean {
  const c = underIceConditions(f, rules);
  return c.ocean && c.chnops;
}

/** Aparece más despacio que en un planeta: `underIce.stableMy` (750 M años) de estabilidad. */
export function underIceDue(stableYears: number, rules: Rules, m: MoonRules = MOONS): boolean {
  return stableYears >= lifeYears(m.underIce.stableMy, rules);
}

/** La etapa más alta bajo el hielo (Vida compleja: sin cielo, fuego ni metales no hay Tribus). */
export function underIceCap(rules: Rules, m: MoonRules = MOONS): number {
  return Math.min(stageIndex(m.underIce.maxStage, rules), maxStageIndex(rules));
}

/** ¿Brilla ya a través de las grietas (y por tanto se sabe que tiene océano)? */
export function glowsThroughIce(stage: number, rules: Rules, m: MoonRules = MOONS): boolean {
  return stage >= stageIndex(m.underIce.glowStage, rules);
}
