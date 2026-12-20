// Reglas puras de las civilizaciones (sección 7 del GDD): qué sabe hacer cada etapa, quién gana
// una guerra, cuánto quita la Plaga y a qué alcanzan un rayo gamma o un fogonazo.
import type { LifeRules, Personality, Rules } from './config';
import { stageIndex } from './life';
import { raceOf } from './races';

export type Ability = keyof LifeRules['abilities'];

/** ¿Sabe hacer esto una civilización en la etapa `index`? */
export function hasAbility(index: number, ability: Ability, rules: Rules): boolean {
  const from = stageIndex(rules.life.abilities[ability], rules);
  return from >= 0 && index >= from;
}

/** Un bando de una guerra. */
export interface WarSide {
  stage: number;
  systems: number;
}

/** Favorita: la de etapa más alta; si empatan, la de más sistemas; si no, la que defiende (b). */
export function favorite(a: WarSide, b: WarSide): 'a' | 'b' {
  if (a.stage !== b.stage) return a.stage > b.stage ? 'a' : 'b';
  if (a.systems !== b.systems) return a.systems > b.systems ? 'a' : 'b';
  return 'b';
}

/** Quién gana: la favorita, salvo sorpresa (`roll` < war.surprise, con el azar del mundo). */
export function resolveWar(a: WarSide, b: WarSide, roll: number, rules: Rules): 'a' | 'b' {
  const fav = favorite(a, b);
  if (roll >= rules.life.war.surprise) return fav;
  return fav === 'a' ? 'b' : 'a';
}

/** Sistemas que pierde con la Plaga (la mitad, hacia abajo). */
export function plagueLoss(systems: number, rules: Rules): number {
  return Math.floor(systems * rules.life.plague.systemsLost);
}

/**
 * ¿Pasa el rayo gamma (de (x, y) en la dirección (dx, dy), lengthCells de largo y widthCells de
 * ancho a cada lado) por el punto (px, py)?
 */
export function rayReaches(
  x: number,
  y: number,
  dx: number,
  dy: number,
  px: number,
  py: number,
  rules: Rules,
): boolean {
  const len = Math.hypot(dx, dy);
  if (len === 0) return false;
  const ux = dx / len;
  const uy = dy / len;
  const t = (px - x) * ux + (py - y) * uy;
  if (t < 0 || t > rules.life.grb.lengthCells) return false;
  const off = Math.abs((px - x) * uy - (py - y) * ux);
  return off <= rules.life.grb.widthCells;
}

/** Probabilidad de un fogonazo en `years` años (uno de media cada stars.flare.everyMy). */
export function flareChance(years: number, rules: Rules, activity = 1): number {
  const f = rules.stars.flare;
  const mean = ((f.everyMyMin + f.everyMyMax) / 2) * 1e6;
  return mean > 0 ? Math.min(1, (years * Math.max(0, activity)) / mean) : 0;
}

/** Qué le hace un fogonazo a la vida que aún no es civilización, con un número al azar 0–1. */
export type FlareEffect = 'kill' | 'mutate_up' | 'mutate_down' | 'survive';

export function flareEffect(roll: number, rules: Rules): FlareEffect {
  const f = rules.stars.flare;
  if (roll < f.killChance) return 'kill';
  if (roll < f.killChance + f.mutateUpChance) return 'mutate_up';
  if (roll < f.killChance + f.mutateUpChance + f.mutateDownChance) return 'mutate_down';
  return 'survive';
}

/** La personalidad de una civilización (la primera de la lista si no se encuentra). */
export function personalityOf(id: string | undefined, rules: Rules): Personality {
  const list = rules.life.personalities;
  return list.find((p) => p.id === id) ?? list[0]!;
}

/**
 * Los ritmos de una civilización: los de su personalidad inclinados por su raza (data/races.json).
 * Los ritmos se multiplican y la alianza se suma. La esperanza de vida de la raza (`lifespan`) es
 * un sesgo más (`life.longevity`): las longevas investigan más deprisa y se expanden más despacio
 * (ritmo del laboratorio × vida^−lab, de la expansión × vida^expansion; menos ritmo = más rápido).
 * Con `lean` (civ.lean, hito 8), además, lo que la empujan los rasgos de sus linajes.
 */
export function civBias(
  personality: string | undefined,
  race: string | undefined,
  rules: Rules,
  lean?: Record<string, number>,
): Personality {
  const p = personalityOf(personality, rules);
  const def = raceOf(race);
  const r = def.bias;
  const life = def.lifespan ?? 1;
  const lg = rules.life.longevity;
  return leanedBias(
    {
      ...p,
      alliance: p.alliance + r.alliance,
      expansionPace: p.expansionPace * r.expansionPace * life ** lg.expansion,
      labPace: p.labPace * r.labPace * life ** -lg.lab,
    },
    lean,
    rules,
  );
}

/**
 * Los ritmos de una civilización inclinados por sus linajes: de cada número, la parte `lean[k]`
 * del camino hacia el de la personalidad k (en proporción para los ritmos).
 */
export function leanedBias(
  base: Personality,
  lean: Record<string, number> | undefined,
  rules: Rules,
): Personality {
  if (!lean) return base;
  const out = { ...base };
  for (const [k, share] of Object.entries(lean)) {
    const to = rules.life.personalities.find((p) => p.id === k);
    if (!to || share <= 0) continue;
    const own = rules.life.personalities.find((p) => p.id === base.id) ?? to;
    // La alianza se suma; los ritmos se multiplican (así no se pierde lo que les pone la raza).
    out.alliance += share * (to.alliance - own.alliance);
    out.expansionPace *= 1 + share * (to.expansionPace / own.expansionPace - 1);
    out.labPace *= 1 + share * (to.labPace / own.labPace - 1);
  }
  return out;
}

/** Probabilidad de aliarse entre dos civilizaciones, con lo que suman sus personalidades. */
export function allianceChance(a: Personality, b: Personality, rules: Rules): number {
  return Math.min(1, Math.max(0, rules.life.war.allianceChance + a.alliance + b.alliance));
}

/**
 * Años entre dos reclamaciones de sistema: el ritmo base (M años) por el de su personalidad y por
 * el freno de tamaño, 1 + (sistemas − sprawlFrom) / sprawlSystems por encima de `sprawlFrom`. Un
 * imperio pequeño no lo nota; uno grande crece despacio.
 */
export function claimIntervalYears(
  everyMy: number,
  pace: number,
  systems: number,
  rules: Rules,
): number {
  const { sprawlFrom, sprawlSystems } = rules.life.expansion;
  const extra = Math.max(0, systems - sprawlFrom);
  const brake = sprawlSystems > 0 ? 1 + extra / sprawlSystems : 1;
  return everyMy * 1e6 * pace * brake;
}

/** Probabilidad de que se escinda una parte en esta comprobación (0 por debajo de minSystems). */
export function secessionChance(systems: number, years: number, rules: Rules): number {
  const s = rules.life.expansion.secession;
  if (systems < s.minSystems) return 0;
  return Math.min(1, s.chancePerMy * (years / 1e6));
}

/** Cuántos sistemas se lleva la parte que se escinde (al menos el suyo, nunca la capital). */
export function secessionSize(systems: number, rules: Rules): number {
  const share = rules.life.expansion.secession.share;
  return Math.max(1, Math.min(systems - 1, Math.round(systems * share)));
}

/**
 * Lo que la esperanza de vida de su raza le hace a una civilización, en una línea para la ficha;
 * null si vive lo normal (lifespan 1).
 */
export function longevityNote(race: string | undefined): string | null {
  const life = raceOf(race).lifespan ?? 1;
  if (life === 1) return null;
  return life > 1 ? 'larga: más ciencia, menos colonias' : 'corta: más colonias, menos ciencia';
}
