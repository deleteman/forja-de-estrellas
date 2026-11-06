// Qué render usa la escena: `canvas` (el de siempre, por defecto hasta acabar la migración) o
// `pixi`. Se elige con `?renderer=pixi` en la dirección (cómodo en el móvil) y se recuerda en el
// navegador; `?renderer=canvas` vuelve atrás.
import type { RendererKind } from './Renderer';

export const RENDERER_KEY = 'forja-de-estrellas:renderer';
export const DEFAULT_RENDERER: RendererKind = 'canvas';

/** Lo mínimo de localStorage que hace falta (para probarlo sin navegador). */
export interface KeyValue {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function parse(value: string | null | undefined): RendererKind | null {
  return value === 'pixi' || value === 'canvas' ? value : null;
}

/** El render elegido: el de la dirección (y se guarda), si no el guardado, si no el de defecto. */
export function chooseRenderer(search: string, storage: KeyValue | null): RendererKind {
  const fromUrl = parse(new URLSearchParams(search).get('renderer'));
  if (fromUrl) {
    try {
      storage?.setItem(RENDERER_KEY, fromUrl);
    } catch {
      // Sin almacenamiento (modo privado): vale solo para esta visita.
    }
    return fromUrl;
  }
  try {
    return parse(storage?.getItem(RENDERER_KEY)) ?? DEFAULT_RENDERER;
  } catch {
    return DEFAULT_RENDERER;
  }
}
