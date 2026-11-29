// Por qué no avanza una vida o una civilización, en pocas palabras: «falta cobre, estaño»,
// «faltan 3 sistemas», «necesita calma». Lo usan la ficha del planeta y la lista de Nombres.
import { elementByZ } from '../../rules/elements';

export interface StuckState {
  stuck: boolean;
  missing: readonly number[];
  needsStability: boolean;
  missingSystems?: number;
  /** No puede pasar de etapa por dónde vive (bajo el hielo): el motivo, tal cual. */
  capped?: string;
}

/** El motivo del atasco, o null si no está atascada (o no se sabe por qué). */
export function stuckReason(s: StuckState): string | null {
  if (!s.stuck) return null;
  if (s.capped) return s.capped;
  if (s.missing.length > 0) {
    const names = s.missing.map((z) => elementByZ(z)?.name.toLowerCase() ?? String(z));
    return `falta ${names.join(', ')}`;
  }
  const n = s.missingSystems ?? 0;
  if (n > 0) return `faltan ${n} ${n === 1 ? 'sistema' : 'sistemas'}`;
  return s.needsStability ? 'necesita calma' : null;
}
