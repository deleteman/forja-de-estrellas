// Generador aleatorio con semilla (mulberry32). Toda la aleatoriedad de la simulación sale de
// aquí, con el estado guardado en el mundo, para que todo móvil vea lo mismo.

export interface RngState {
  seed: number;
}

/** Número en [0, 1) y avanza el estado. */
export function nextRandom(state: RngState): number {
  state.seed = (state.seed + 0x6d2b79f5) | 0;
  let t = state.seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** Número en [min, max). */
export function randomRange(state: RngState, min: number, max: number): number {
  return min + (max - min) * nextRandom(state);
}
