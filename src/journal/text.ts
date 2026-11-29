// Rellena las plantillas del diario con los datos del evento, en palabras: el tipo de estrella
// con su nombre, la etapa con su nombre, las listas con «y».
import planetsJson from '../../data/planets.json';
import { MOONS } from '../rules/moons';
import starsJson from '../../data/stars.json';
import { climateDegrees } from '../render/ui/climateText';
import { causeText } from '../render/ui/planetHistory';
import type { Rules } from '../rules/config';
import { displayName } from '../sim/bodies';
import type { SimEvent } from '../sim/events';
import { findPlanet, planetName } from '../sim/planets';
import { findBody, type World } from '../sim/state';
import { templateFor } from './chronicle';

const STAR_LABELS = (starsJson as { types: Record<string, { label: string }> }).types;
const PLANET_LABELS: Record<string, { label: string }> = {
  ...MOONS.types,
  ...(planetsJson as { types: Record<string, { label: string }> }).types,
};

function lowerFirst(s: string): string {
  return s.charAt(0).toLowerCase() + s.slice(1);
}

/** El nombre de la civilización que hizo de `id` en una guerra (de la lista `names`). */
function warSide(e: SimEvent, id: unknown): string | undefined {
  const names = Array.isArray(e.names) ? (e.names as string[]) : [];
  if (id === e.attackerId) return names[0];
  if (id === e.defenderId) return names[1];
  return undefined;
}

/**
 * Campos que el evento puede no llevar (entradas viejas) y se sacan de sus ids: la estrella de
 * `starId`/`hostId`, el planeta de `planetId`, ganadora y perdedora de una guerra.
 */
const DERIVED: Record<string, (e: SimEvent, world?: World) => string | undefined> = {
  star: (e, world) => {
    const body = world && findBody(world, Number(e.starId ?? e.hostId ?? NaN));
    return body ? displayName(body) : 'un sistema perdido';
  },
  planet: (e, world) => {
    const p = world && e.planetId != null ? findPlanet(world, Number(e.planetId)) : undefined;
    return p ? planetName(p) : 'un planeta perdido';
  },
  // El umbral del clima con su signo («+2 °C»).
  degrees: (e) => (typeof e.at === 'number' ? climateDegrees(e.at) : undefined),
  winner: (e) => warSide(e, e.winnerId),
  loser: (e) => warSide(e, e.loserId),
};

/** Cómo se escribe cada campo especial; el resto, tal cual. */
function fieldText(key: string, value: unknown, rules: Rules): string {
  // El motivo va pegado al texto («: una supernova») y, si no se sabe, no se dice.
  if (key === 'cause') return causeText(value);
  if (value === undefined || value === null || value === '') return '?';
  switch (key) {
    case 'starType':
      return lowerFirst(STAR_LABELS[String(value)]?.label ?? String(value));
    case 'planetType':
      return lowerFirst(PLANET_LABELS[String(value)]?.label ?? String(value));
    case 'stage':
      return rules.life.stages.find((s) => s.id === value)?.label ?? String(value);
    case 'personality':
      return rules.life.personalities.find((p) => p.id === value)?.label ?? String(value);
    case 'names':
      return Array.isArray(value) ? value.join(' y ') : String(value);
    default:
      return String(value);
  }
}

export function fillTemplate(text: string, e: SimEvent, rules: Rules, world?: World): string {
  return text.replace(/\{(\w+)\}/g, (_m, key: string) => {
    const own = e[key];
    const value = own === undefined || own === null ? DERIVED[key]?.(e, world) : own;
    return fieldText(key, value, rules);
  });
}

/** «(y 3 más)» tras una entrada que junta varias del mismo planeta (Chronicle, `group`). */
export function groupedText(e: SimEvent): string {
  const n = Number(e.grouped ?? 0);
  return n > 0 ? ` (y ${n} más)` : '';
}

/** El texto del diario para un evento (vacío si no tiene plantilla). */
export function journalText(e: SimEvent, rules: Rules, world?: World): string {
  const t = templateFor(e);
  return t ? fillTemplate(t.text, e, rules, world) + groupedText(e) : '';
}
