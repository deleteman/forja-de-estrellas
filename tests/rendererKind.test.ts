// Qué render dibuja la escena: Canvas por defecto, Pixi con ?renderer=pixi, y se recuerda.
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_RENDERER,
  RENDERER_KEY,
  chooseRenderer,
  type KeyValue,
} from '../src/render/rendererKind';

function memory(initial: Record<string, string> = {}): KeyValue & { data: Record<string, string> } {
  const data = { ...initial };
  return {
    data,
    getItem: (k) => data[k] ?? null,
    setItem: (k, v) => {
      data[k] = v;
    },
  };
}

describe('chooseRenderer', () => {
  it('por defecto es Pixi (desde la sesión 6)', () => {
    expect(DEFAULT_RENDERER).toBe('pixi');
    expect(chooseRenderer('', memory())).toBe('pixi');
    expect(chooseRenderer('', null)).toBe('pixi');
  });

  it('?renderer=pixi lo elige y lo recuerda', () => {
    const store = memory({ [RENDERER_KEY]: 'canvas' });
    expect(chooseRenderer('?renderer=pixi', store)).toBe('pixi');
    expect(store.data[RENDERER_KEY]).toBe('pixi');
    expect(chooseRenderer('', store)).toBe('pixi');
  });

  it('?renderer=canvas vuelve atrás', () => {
    const store = memory({ [RENDERER_KEY]: 'pixi' });
    expect(chooseRenderer('?renderer=canvas', store)).toBe('canvas');
    expect(chooseRenderer('', store)).toBe('canvas');
  });

  it('un valor desconocido no cambia nada', () => {
    const store = memory({ [RENDERER_KEY]: 'pixi' });
    expect(chooseRenderer('?renderer=webgl9', store)).toBe('pixi');
    expect(chooseRenderer('', memory({ [RENDERER_KEY]: 'raro' }))).toBe('pixi');
  });

  it('sin almacenamiento que funcione, vale solo para esta visita', () => {
    const broken: KeyValue = {
      getItem: () => {
        throw new Error('privado');
      },
      setItem: () => {
        throw new Error('privado');
      },
    };
    expect(chooseRenderer('?renderer=canvas', broken)).toBe('canvas');
    expect(chooseRenderer('', broken)).toBe('pixi');
  });
});
