// Un efecto del mapa que responde a un evento de la simulación. Cada uno es un módulo con los
// eventos que escucha y lo que pone en marcha; registry.ts los junta en una tabla evento → efecto.
import type { Rules } from '../../rules/config';
import type { SimEvent } from '../../sim/events';
import type { MergeSpec } from './starMerge';
import type { StreamSpec } from './tidalStream';

export interface RingSpec {
  x: number;
  y: number;
  /** Radio final en celdas. */
  radius: number;
  colors: readonly string[];
  duration: number;
  thick: number;
}

/** Lo que un efecto puede poner en marcha (lo implementa Effects). */
export interface EffectHost {
  ring(r: RingSpec): void;
  /** n partículas de los colores de `kind` (PARTICLES) que salen de (x, y). */
  burst(x: number, y: number, n: number, kind: string, speed: number): void;
  /** Onda, destello de pantalla, partículas y sacudida: supernovas y kilonova. */
  explosion(x: number, y: number, radius: number, kind: string, flash: string): void;
  flash(color: string, duration: number, strength: number): void;
  shake(seconds: number, amount: number): void;
  disk(x: number, y: number, duration: number): void;
  beam(x: number, y: number, dx: number, dy: number, length: number): void;
  /** Una estrella que un agujero negro estira y se come (tidalStream.ts). */
  stream(s: StreamSpec): void;
  /** Dos estrellas que chocan y se funden (starMerge.ts). */
  merge(m: MergeSpec): void;
}

/** Dónde pasó el evento (en celdas) y la masa que trae (1 si no la trae). */
export interface EffectAt {
  x: number;
  y: number;
  mass: number;
}

export interface EffectModule {
  /** Tipos de evento a los que responde. */
  events: readonly string[];
  start(fx: EffectHost, at: EffectAt, e: SimEvent, rules: Rules): void;
}
