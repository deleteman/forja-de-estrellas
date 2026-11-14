// Textos de la pantalla de leyes: nombre, qué cambia y su efecto con números de verdad, sacados de
// las reglas (los textos son del diseñador, en data/laws.json; aquí solo se rellenan {huecos}).
import lawsJson from '../../../data/laws.json';
import type { Rules } from '../../rules/config';
import { ELEMENTS } from '../../rules/elements';
import { GROUP_COUNT } from '../../rules/groups';
import { initialSources, mapSizeFor, paintMix } from '../../rules/laws';
import { lifeYears } from '../../rules/life';
import { habitableZone, luminosityForMass } from '../../rules/planets';
import { ignitionMass, lifetimeMy } from '../../rules/stars';
import { formatAU, formatAgeShort, formatMass, formatNumber, formatPercent } from '../format';

export interface LawText {
  label: string;
  short?: string;
  what: string;
  effect?: string;
  zero?: string;
  on?: string;
  off?: string;
  planetsYes?: string;
  planetsNo?: string;
  /** Tamaño del mapa: el efecto en el universo infinito. */
  infinite?: string;
}

const TEXTS = lawsJson.laws as Record<string, LawText>;
export const LAWS_INTRO: string = lawsJson.intro;
export const NOW_LABEL: string = lawsJson.now;
export const NORMAL_LABEL: string = lawsJson.normal;

/** Textos de una ley (o, si falta en data/laws.json, su id como nombre). */
export function lawText(id: string): LawText {
  return TEXTS[id] ?? { label: id, what: '' };
}

/** Rellena los {huecos} de una plantilla; los que no se conocen se quedan como están. */
export function fillTemplate(template: string, values: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (m, key: string) => values[key] ?? m);
}

/** Metales (lo que no es hidrógeno ni helio) del gas que pinta el Pincel. */
function paintedMetals(rules: Rules): number {
  const mix = paintMix(rules);
  const total = mix.slice(0, GROUP_COUNT).reduce((a, b) => a + b, 0);
  return total > 0 ? 1 - ((mix[0] ?? 0) + (mix[1] ?? 0)) / total : 0;
}

/** Los números que pueden salir en los textos, con las leyes de `rules`. */
export function lawValues(rules: Rules): Record<string, string> {
  const lum = luminosityForMass(1, rules);
  const [inner, outer] = habitableZone(lum, rules);
  const metals = paintedMetals(rules);
  const sources = ['bigbang', ...initialSources(rules)];
  const size = mapSizeFor(rules);
  return {
    ignition: formatMass(ignitionMass(rules)),
    sunLife: formatAgeShort(lifetimeMy(1, rules) * 1e6),
    blueLife: formatAgeShort(lifetimeMy(15, rules) * 1e6),
    brightness: formatNumber(lum, 1).replace(/,0$/, ''),
    temperate: `${formatAU(inner).replace(' UA', '')} a ${formatAU(outer)}`,
    lifeStart: formatAgeShort(lifeYears(rules.life.stableMy, rules)),
    metals: formatPercent(metals),
    elements: String(ELEMENTS.filter((e) => sources.includes(e.source)).length),
    planets: '',
    every: formatAgeShort(rules.chaos.everyMy * 1e6),
    cols: String(size.cols),
    rows: String(size.rows),
  };
}

/**
 * Lo que hace la ley con las leyes de `rules`: su efecto con números, el texto de «a cero» si la
 * ley está a 0, o el de encendido/apagado en un interruptor.
 */
export function lawEffect(id: string, rules: Rules): string {
  const t = lawText(id);
  const value = (rules.laws as Record<string, number | boolean>)[id];
  if (typeof value === 'boolean') {
    const text = value ? t.on : t.off;
    return text ? fillTemplate(text, lawValues(rules)) : '';
  }
  if (value === 0 && t.zero) return t.zero;
  if (id === 'mapSize' && mapSizeFor(rules).infinite && t.infinite) return t.infinite;
  if (!t.effect) return '';
  const values = lawValues(rules);
  if (id === 'initialMetallicity') {
    const yes = paintedMetals(rules) >= rules.planets.minMetallicity;
    values.planets = (yes ? t.planetsYes : t.planetsNo) ?? '';
  }
  return fillTemplate(t.effect, values).trim();
}
