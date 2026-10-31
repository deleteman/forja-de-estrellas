// Diario de eventos: la única salida de la simulación hacia el resto del juego.
// La simulación solo añade eventos al mundo; quien quiera reaccionar se suscribe al bus.

export interface SimEvent {
  type: string;
  year: number;
  x?: number;
  y?: number;
  /** Datos propios del evento (masa, tipo, nombre...). */
  [key: string]: unknown;
}

export type EventListener = (event: SimEvent) => void;

/** Observador: reparte los eventos a quien se haya suscrito, sin que la simulación los conozca. */
export class EventBus {
  private listeners = new Set<EventListener>();

  subscribe(listener: EventListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  publish(event: SimEvent): void {
    for (const l of this.listeners) l(event);
  }
}

/** Tamaño máximo del diario guardado (los contadores de logros van aparte). */
export const JOURNAL_LIMIT = 2000;
