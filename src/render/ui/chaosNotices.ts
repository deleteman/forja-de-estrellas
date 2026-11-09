// Avisos del modo caos: uno por tipo de evento (sim/chaos.ts). Un evento nuevo es una línea más.
import type { SimEvent } from '../../sim/events';

const CHAOS_NOTICES: Record<string, string> = {
  rogue_star: '¡Caos! Una estrella errante entra en el mapa',
  wandering_black_hole: '¡Caos! Un agujero negro vagabundo entra en el mapa',
  giant_comet: '¡Caos! Un cometa gigante cae sobre un planeta',
};

/** Texto del aviso de un evento `chaos_event` (null si no es uno o no tiene texto). */
export function chaosNotice(e: SimEvent): string | null {
  if (e.type !== 'chaos_event') return null;
  return CHAOS_NOTICES[String(e.kind)] ?? null;
}
