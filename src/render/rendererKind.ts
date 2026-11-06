// Qué render usa la escena: `pixi` (por defecto desde la sesión 6 de la migración) o `canvas` (el
// de antes). Se elige con `?renderer=canvas` o `?renderer=pixi` en la dirección (cómodo en el
// móvil) y se recuerda en el navegador. Si Pixi no arranca (sin WebGL), la escena la sigue pintando
// el Canvas 2D.
import type { RendererKind } from './Renderer';

export const RENDERER_KEY = 'forja-de-estrellas:renderer';
export const DEFAULT_RENDERER: RendererKind = 'pixi';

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
