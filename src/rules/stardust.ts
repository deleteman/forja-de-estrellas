// Polvo de estrellas (sección 11 del GDD): la moneda que dan los logros. Cuanto más fáciles ponen
// las cosas las leyes, menos polvo da cada logro. Puro: los pesos salen de rules.stardust.
import type { Rules } from './config';
import { SLIDERS, type Laws } from './laws';

/** Categorías que dan siempre su polvo entero (Científico loco pide cambiar las leyes). */
export const FULL_DUST_CATEGORIES: readonly string[] = ['G'];

/**
 * Cuánto quita esta ley ahora (de 0 a su peso): en un deslizador, en proporción a lo que se aleja
 * de lo normal hacia su lado fácil; en un interruptor, todo su peso si está en el lado fácil y no
 * es lo normal. Hacia el lado difícil no quita (ni da).
 */
export function lawDustCut(id: string, laws: Laws, normal: Laws, rules: Rules): number {
  const def = rules.stardust.laws[id];
  if (!def || def.weight <= 0) return 0;
  const now = (laws as unknown as Record<string, number | boolean>)[id];
  const usual = (normal as unknown as Record<string, number | boolean>)[id];
  if (now === usual) return 0;
  if (typeof now === 'boolean') {
    const easyOn = def.easy === 'on';
    return now === easyOn && (def.easy === 'on' || def.easy === 'off') ? def.weight : 0;
  }
  const lim = rules.lawLimits[id];
  if (!SLIDERS.some((l) => l.id === id) || !lim) return 0;
  if (typeof now !== 'number' || typeof usual !== 'number') return 0;
  const room = def.easy === 'up' ? lim.max - usual : def.easy === 'down' ? usual - lim.min : 0;
  if (room <= 0) return 0;
  const toward = def.easy === 'up' ? now - usual : usual - now;
  return def.weight * Math.min(1, Math.max(0, toward / room));
}

/** Parte del polvo que da un logro con estas leyes (1 con las normales; nunca menos de `min`). */
export function dustFactor(laws: Laws, normal: Laws, rules: Rules): number {
  let cut = 0;
  for (const id of Object.keys(rules.stardust.laws)) cut += lawDustCut(id, laws, normal, rules);
  return Math.max(rules.stardust.min, Math.min(1, 1 - cut));
}

/** Polvo de un logro de `points` puntos: redondeo hacia arriba, nunca menos de 1. */
export function dustFor(points: number, factor: number, category: string): number {
  if (points <= 0) return 0;
  if (FULL_DUST_CATEGORIES.includes(category)) return points;
  return Math.max(1, Math.ceil(points * factor - 1e-9));
}

/** «70 %». */
export function dustPercentText(factor: number): string {
  return `${Math.round(factor * 100)} %`;
}
