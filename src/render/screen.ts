// Canvas de baja resolución (384 × 256) escalado para llenar la pantalla sin deformarse.

export const VIEW_W = 384;
export const VIEW_H = 256;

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
  const width = Math.floor(w * scale);
  const height = Math.floor(h * scale);
  return {
    width,
    height,
    left: Math.floor((viewW - width) / 2),
    top: Math.floor((viewH - height) / 2),
    scale,
  };
}

export function createScreen(parent: HTMLElement): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
} {
  const canvas = document.createElement('canvas');
  canvas.width = VIEW_W;
  canvas.height = VIEW_H;
  canvas.id = 'screen';
  parent.appendChild(canvas);

  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) throw new Error('Este navegador no soporta Canvas 2D');
  ctx.imageSmoothingEnabled = false;

  const resize = () => {
    const fit = fitToViewport(window.innerWidth, window.innerHeight);
    canvas.style.width = `${fit.width}px`;
    canvas.style.height = `${fit.height}px`;
    canvas.style.left = `${fit.left}px`;
    canvas.style.top = `${fit.top}px`;
  };
  resize();
  window.addEventListener('resize', resize);
  window.visualViewport?.addEventListener('resize', resize);

  return { canvas, ctx };
}
