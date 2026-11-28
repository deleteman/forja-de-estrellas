// La línea «Clima: +2 °C ↑» de la ficha del planeta (fase 9, anexo 1 § 3) y el aviso al cruzar
// el umbral de `warnAtC` en un planeta con civilización. Puro: del planeta y el mundo sale el texto.
import { CLIMATE, climateLevel, climateTrend, climateWarns, driverFor } from '../../rules/climate';
import type { Rules } from '../../rules/config';
import { stageAt } from '../../rules/life';
import { findCiv } from '../../sim/civ';
import type { SimEvent } from '../../sim/events';
import { thresholdClimateC, type Planet } from '../../sim/planets';
import type { World } from '../../sim/state';
import { formatNumber } from '../format';
import { THEME } from './widgets';

export const CLIMATE_WARM = '#ff8a4a';
export const CLIMATE_COLD = '#8ad8ff';

/** «+2 °C», «-1,5 °C», «0 °C»: un decimal, sin «,0». */
export function climateDegrees(c: number): string {
  const r = Math.round(c * 10) / 10;
  if (r === 0) return '0 °C';
  const n = formatNumber(Math.abs(r), 1).replace(/,0$/, '');
  return `${r > 0 ? '+' : '−'}${n} °C`;
}

/** «+2 °C ↑»: los grados y la flecha de hacia dónde va (sin flecha si se queda). */
export function climateRowText(c: number, dir: -1 | 0 | 1): string {
  const arrow = dir > 0 ? ' ↑' : dir < 0 ? ' ↓' : '';
  return climateDegrees(c) + arrow;
}

/** Color de la línea: cálido desde +2, frío desde −2, normal entre medias. */
export function climateColor(level: number): string {
  if (level >= 2) return CLIMATE_WARM;
  if (level <= -2) return CLIMATE_COLD;
  return THEME.text;
}

/** La etapa de la civilización que manda en el planeta (null: sin civilización). */
function stageOf(world: World | undefined, rules: Rules, p: Planet): string | null {
  const civ = world && p.life?.civId != null ? findCiv(world, p.life.civId) : undefined;
  return civ ? (stageAt(civ.stage, rules)?.id ?? null) : null;
}

/**
 * La línea de clima de la ficha, o null si no hay nada que contar (clima en 0, quieto y sin
 * civilización que lo mueva).
 */
export function climateLine(
  world: World | undefined,
  rules: Rules,
  p: Planet,
  data = CLIMATE,
): { text: string; color: string } | null {
  const c = thresholdClimateC(p);
  const stage = stageOf(world, rules, p);
  const dir = p.greenhouse ? 1 : climateTrend(p.climate ?? 0, driverFor(stage, rules, data), data);
  if (Math.abs(c) < 0.05 && dir === 0 && stage === null) return null;
  return { text: climateRowText(c, dir), color: climateColor(climateLevel(c, data)) };
}

/**
 * «¡Isla llega a +2 °C: el mar sube y se lleva sus costas!» para el cruce de `warnAtC` con
 * civilización; null para cualquier otro evento.
 */
export function climateNotice(e: SimEvent, data = CLIMATE): string | null {
  if (e.type !== 'climate_changed') return null;
  if (!climateWarns(Number(e.at), e.up === true, e.hasCiv === true, data)) return null;
  return `¡${String(e.planet)} llega a ${climateDegrees(Number(e.at))}: el mar sube y se lleva sus costas!`;
}
