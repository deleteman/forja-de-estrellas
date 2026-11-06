// Canvas de baja resolución escalado para llenar la pantalla sin deformarse. La altura lógica es
// 256 y el ancho se estira con la pantalla (de 384 a MAX_W): en un móvil apaisado alargado el
// juego ocupa todo el ancho en vez de dejar bandas negras. Si la pantalla es más cuadrada que 3:2,
// crece la altura. VIEW_W y VIEW_H cambian al girar o redimensionar (los importadores ven siempre
// el valor actual), así que la interfaz se coloca respecto a ellos en cada fotograma.

export const BASE_W = 384;
export const BASE_H = 256;
export const MAX_W = 640;
export const MAX_H = 384;

export let VIEW_W = BASE_W;
export let VIEW_H = BASE_H;

/** Resolución lógica para una pantalla de viewW × viewH píxeles CSS. */
export function logicalSize(viewW: number, viewH: number): { w: number; h: number } {
  if (!(viewW > 0) || !(viewH > 0)) return { w: BASE_W, h: BASE_H };
  const aspect = viewW / viewH;
  if (aspect >= BASE_W / BASE_H) {
    return { w: Math.min(MAX_W, Math.round(BASE_H * aspect)), h: BASE_H };
  }
  return { w: BASE_W, h: Math.min(MAX_H, Math.round(BASE_W / aspect)) };
}

type ResizeListener = (w: number, h: number) => void;
const listeners = new Set<ResizeListener>();

/** Avisa cuando cambia la resolución lógica (la cámara se reencuadra). */
export function onViewResize(fn: ResizeListener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Cambia la resolución lógica. Devuelve si ha cambiado. */
export function setViewSize(w: number, h: number): boolean {
  if (w === VIEW_W && h === VIEW_H) return false;
  VIEW_W = w;
  VIEW_H = h;
  for (const fn of listeners) fn(w, h);
  return true;
}

export interface Fit {
  width: number;
  height: number;
  left: number;
  top: number;
  scale: number;
}

/** Tamaño y posición CSS del canvas para que quepa entero en la ventana, centrado. */
export function fitToViewport(viewW: number, viewH: number, w = VIEW_W, h = VIEW_H): Fit {
  const scale = Math.max(0, Math.min(viewW / w, viewH / h));
  const width = Math.round(w * scale);
  const height = Math.round(h * scale);
  return {
    width,
    height,
    left: Math.floor((viewW - width) / 2),
    top: Math.floor((viewH - height) / 2),
    scale,
  };
}

export interface Screen {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  /**
   * Pone un lienzo debajo del de la interfaz con su mismo tamaño y posición en pantalla (el de Pixi).
   * Su resolución la lleva quien lo dibuja; aquí solo se coloca.
   */
  addLayerBelow(layer: HTMLCanvasElement): void;
}

/**
 * Crea el lienzo de la interfaz. Con `transparent`, la escena se dibuja en otro lienzo debajo
 * (addLayerBelow) y este solo lleva la interfaz encima.
 */
export function createScreen(parent: HTMLElement, transparent = false): Screen {
  const canvas = document.createElement('canvas');
  canvas.width = VIEW_W;
  canvas.height = VIEW_H;
  canvas.id = 'screen';
  canvas.className = 'pixel-layer';
  parent.appendChild(canvas);
  const layers: HTMLCanvasElement[] = [canvas];

  const ctx = canvas.getContext('2d', { alpha: transparent });
  if (!ctx) throw new Error('Este navegador no soporta Canvas 2D');
  ctx.imageSmoothingEnabled = false;

  const place = (layer: HTMLCanvasElement, fit: Fit) => {
    layer.style.width = `${fit.width}px`;
    layer.style.height = `${fit.height}px`;
    layer.style.left = `${fit.left}px`;
    layer.style.top = `${fit.top}px`;
  };
  let lastFit: Fit | null = null;

  const resize = () => {
    // El contenedor ya descuenta la muesca y las esquinas redondeadas (safe-area en el CSS).
    const availW = parent.clientWidth || window.innerWidth;
    const availH = parent.clientHeight || window.innerHeight;
    const size = logicalSize(availW, availH);
    setViewSize(size.w, size.h);
    if (canvas.width !== VIEW_W || canvas.height !== VIEW_H) {
      canvas.width = VIEW_W;
      canvas.height = VIEW_H;
      ctx.imageSmoothingEnabled = false;
    }
    lastFit = fitToViewport(availW, availH);
    for (const layer of layers) place(layer, lastFit);
  };
  resize();
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', () => setTimeout(resize, 100));
  window.visualViewport?.addEventListener('resize', resize);

  return {
    canvas,
    ctx,
    addLayerBelow(layer) {
      layer.classList.add('pixel-layer');
      parent.insertBefore(layer, canvas);
      layers.push(layer);
      if (lastFit) place(layer, lastFit);
    },
  };
}
