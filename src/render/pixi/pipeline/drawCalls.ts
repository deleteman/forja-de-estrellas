// Lo que mide el panel de rendimiento en Pixi: las llamadas de dibujo de WebGL (envolviendo las del
// contexto; lo que se dibuja no cambia; en WebGPU no hay contexto y el panel enseña «-») y la
// memoria de las texturas.

const DRAW_METHODS = [
  'drawElements',
  'drawArrays',
  'drawElementsInstanced',
  'drawArraysInstanced',
] as const;

export interface DrawCallCounter {
  /** Llamadas desde el último `reset`. */
  readonly count: number;
  reset(): void;
}

type Drawable = Partial<Record<(typeof DRAW_METHODS)[number], (...args: unknown[]) => unknown>>;

export function countDrawCalls(gl: object): DrawCallCounter {
  const counter = { count: 0, reset: () => (counter.count = 0) };
  const target = gl as Drawable;
  for (const name of DRAW_METHODS) {
    const original = target[name];
    if (typeof original !== 'function') continue;
    target[name] = function (this: unknown, ...args: unknown[]) {
      counter.count++;
      return original.apply(this, args);
    };
  }
  return counter;
}

/** Bytes de las texturas en la GPU (4 por píxel). Se salta los huecos que deja Pixi al destruir. */
export function textureMemory(
  sources: readonly ({ pixelWidth: number; pixelHeight: number } | null | undefined)[],
): number {
  let bytes = 0;
  for (const t of sources) if (t) bytes += t.pixelWidth * t.pixelHeight * 4;
  return bytes;
}
