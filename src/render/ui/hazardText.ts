// Lo que amenaza ahora al planeta, en una línea de la ficha (fase 9): por qué no aparece la vida
// («Bombardeo: quedan 320 M años»), lo que le puede caer («Cinturón cerca: impactos cada ~900 M
// años») y los finales del clima en marcha. Cada línea es una entrada de HAZARD_NOTES.
import { beltChancePer100My, meanEveryMy } from '../../rules/naturalDisasters';
import type { Rules } from '../../rules/config';
import { bombardmentEndOf, inBombardment, systemBelts } from '../../sim/natural/common';
import type { Planet } from '../../sim/planets';
import { findCiv, planetCivIds } from '../../sim/civ';
import { probeLeftYears } from '../../sim/moonColonies';
import { terraformNote } from './terraformText';
import { thawLeftYears } from '../../sim/moonPowers';
import { populationLosses } from '../../sim/populationLoss';
import type { World } from '../../sim/state';

/** Millones de años, redondeado a dos cifras (320, 1.200, 45). */
export function roundMy(my: number): string {
  if (!Number.isFinite(my)) return '∞';
  const digits = Math.max(0, Math.floor(Math.log10(Math.max(1, my))) - 1);
  const step = Math.pow(10, digits);
  return (Math.max(1, Math.round(my / step)) * step).toLocaleString('es-ES');
}

type HazardNote = (world: World, rules: Rules, p: Planet) => string | null;

export const HAZARD_NOTES: readonly HazardNote[] = [
  terraformNote,
  (world, _rules, p) =>
    inBombardment(world, p)
      ? `Bombardeo: quedan ${roundMy((bombardmentEndOf(world, p) - world.year) / 1e6)} M años`
      : null,
  (world, _rules, p) => {
    const g = p.greenhouse;
    if (!g || g.done) return null;
    return `Invernadero: lava en ${roundMy(Math.max(0, g.until - world.year) / 1e6)} M años`;
  },
  (world, _rules, p) => {
    const left = thawLeftYears(world, p);
    return left !== null ? `Deshielo: oceánico en ${roundMy(left / 1e6)} M años` : null;
  },
  (world, _rules, p) => {
    const base = p.moon?.base;
    if (!base) return null;
    const who = findCiv(world, base.civId)?.name ?? 'una civilización';
    const left = probeLeftYears(world, p);
    return left !== null
      ? `Base de ${who}: sondeo en ${roundMy(left / 1e6)} M años`
      : `Base de ${who}: océano sondeado`;
  },
  (_world, _rules, p) => (p.frozenSince !== undefined ? 'Bola de nieve: helado entero' : null),
  (world, _rules, p) => {
    if (p.cls === 'giant') return null;
    const per = systemBelts(world, p).reduce(
      (s, b) => s + beltChancePer100My(p.distance, b.distance),
      0,
    );
    return per > 0 ? `Cinturón cerca: impactos cada ~${roundMy(meanEveryMy(per))} M años` : null;
  },
  (world, _rules, p) =>
    p.eruption
      ? `Supervolcán: estalla en ${roundMy(Math.max(0, p.eruption.year - world.year) / 1e6)} M años (evacuando)`
      : null,
  (world, _rules, p) => {
    const loss = populationLossNote(world, p);
    return loss ? `Población ${loss}` : null;
  },
];

/**
 * «−25 %: el clima»: lo que se pierde de población y por qué (lo usan la ficha y la pestaña
 * Vida). null si nada le quita población o no hay civilización a quien quitársela.
 */
export function populationLossNote(world: World, p: Planet): string | null {
  if (planetCivIds(p).length === 0) return null;
  const losses = populationLosses(world, p);
  if (losses.length === 0) return null;
  const share = Math.round((1 - losses.reduce((f, l) => f * l.factor, 1)) * 100);
  return `−${share} %: ${losses.map((l) => l.reason).join(' y ')}`;
}

/** Las líneas de amenaza del planeta, en orden. */
export function hazardNotes(world: World, rules: Rules, p: Planet): string[] {
  return HAZARD_NOTES.map((n) => n(world, rules, p)).filter((t): t is string => t !== null);
}
