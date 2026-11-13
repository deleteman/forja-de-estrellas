// Taller del editor: el escenario que se está diseñando, guardado aparte de la partida. Mientras
// hay taller, el juego abre su universo en lugar de la partida (que sigue guardada, intacta):
// - `edit`: el diseño, con el tiempo parado y todo gratis;
// - `test`: «Probar», el diseño desde el principio con el tiempo corriendo. Lo que pase en la
//   prueba no cambia el diseño: al volver al editor se abre otra vez el diseño.
// Salir del editor borra el taller y se vuelve a la partida.
import type { Scenario } from './scenario';

export type WorkshopMode = 'edit' | 'test';

export interface Workshop {
  mode: WorkshopMode;
  /** El diseño (el escenario completo, sin pasar por el código: no pierde precisión). */
  design: Scenario;
  title: string;
  description: string;
}

export const WORKSHOP_KEY = 'forja-de-estrellas:taller';

/** ¿Es esto un taller que se puede abrir? (lo leído de localStorage puede venir roto). */
export function isWorkshop(raw: unknown): raw is Workshop {
  if (typeof raw !== 'object' || raw === null) return false;
  const w = raw as Partial<Workshop>;
  return (
    (w.mode === 'edit' || w.mode === 'test') &&
    typeof w.design === 'object' &&
    w.design !== null &&
    typeof w.title === 'string' &&
    typeof w.description === 'string'
  );
}

export function readWorkshop(): Workshop | null {
  try {
    const text = localStorage.getItem(WORKSHOP_KEY);
    const raw: unknown = text ? JSON.parse(text) : null;
    return isWorkshop(raw) ? raw : null;
  } catch {
    return null;
  }
}

/** Guarda el taller, o lo borra con null. */
export function writeWorkshop(w: Workshop | null): void {
  try {
    if (w) localStorage.setItem(WORKSHOP_KEY, JSON.stringify(w));
    else localStorage.removeItem(WORKSHOP_KEY);
  } catch {
    // Sin almacenamiento: el editor funciona, pero no sobrevive a cerrar la app.
  }
}

/**
 * Lo que se guarda de la partida mientras hay taller: la partida tal como estaba (`saved`), con el
 * progreso de ahora (logros, tienda y medallas; el reto en marcha es el de la partida).
 */
export function progressInto(
  saved: string,
  progress: { tracker: unknown; shop: unknown; best: Record<string, unknown> },
): string | null {
  try {
    const data = JSON.parse(saved) as Record<string, unknown>;
    const challenges = (data.challenges ?? {}) as Record<string, unknown>;
    return JSON.stringify({
      ...data,
      tracker: progress.tracker,
      shop: progress.shop,
      challenges: { ...challenges, best: progress.best },
    });
  } catch {
    return null;
  }
}
