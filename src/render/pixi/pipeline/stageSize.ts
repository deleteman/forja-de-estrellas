// Tamaño del escenario de Pixi: todo se dibuja a la resolución lógica del juego (la misma que el
// canvas de la interfaz, render/screen.ts) y el navegador lo escala a la pantalla sin suavizado.
// Puro: no importa pixi.js.
import { fitToViewport, logicalSize, type Fit } from '../../screen';

export interface StageSize {
  /** Resolución interna: la textura en la que se dibuja todo. */
  internal: { w: number; h: number };
  /** Tamaño y posición CSS del lienzo, igual que el de la interfaz. */
  css: Fit;
}

/** Para un hueco de availW × availH píxeles CSS. */
export function pixelStageSize(availW: number, availH: number): StageSize {
  const internal = logicalSize(availW, availH);
  return { internal, css: fitToViewport(availW, availH, internal.w, internal.h) };
}
