// Rellena las plantillas del diario con los datos del evento, en palabras: el tipo de estrella
// con su nombre, la etapa con su nombre, las listas con «y».
import planetsJson from '../../data/planets.json';
import starsJson from '../../data/stars.json';
import type { Rules } from '../rules/config';
import type { SimEvent } from '../sim/events';
import { templateFor } from './chronicle';

const STAR_LABELS = (starsJson as { types: Record<string, { label: string }> }).types;
const PLANET_LABELS = (planetsJson as { types: Record<string, { label: string }> }).types;

function lowerFirst(s: string): string {
  return s.charAt(0).toLowerCase() + s.slice(1);
}

/** Cómo se escribe cada campo especial; el resto, tal cual. */
function fieldText(key: string, value: unknown, rules: Rules): string {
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

export function fillTemplate(text: string, e: SimEvent, rules: Rules): string {
  return text.replace(/\{(\w+)\}/g, (_m, key: string) => fieldText(key, e[key], rules));
}

/** El texto del diario para un evento (vacío si no tiene plantilla). */
export function journalText(e: SimEvent, rules: Rules): string {
  const t = templateFor(e);
  return t ? fillTemplate(t.text, e, rules) : '';
}
