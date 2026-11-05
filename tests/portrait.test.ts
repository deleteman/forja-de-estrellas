// Retrato de 32 × 32 de una civilización: la rejilla sale entera de sus rasgos, siempre igual,
// con fondo, contorno, la ropa de su bandera y el tamaño que pide la altura de la raza.
import { describe, expect, it } from 'vitest';
import { RACES, makeTraits, raceOf } from '../src/rules/races';
import { PORTRAIT_PX, PixelGrid, shade } from '../src/render/portrait/grid';
import { HEADS, headShape } from '../src/render/portrait/heads';
import { civPortrait, drawPortrait, portraitPixels } from '../src/render/portrait/portrait';

const CLOTHES = { main: '#5ad8ff', trim: '#ffd65a' };

function fakeCtx(): { ctx: CanvasRenderingContext2D; fills: number } {
  const out = { fills: 0 } as { ctx: CanvasRenderingContext2D; fills: number };
  const state: Record<string | symbol, unknown> = { fillStyle: '', imageSmoothingEnabled: true };
  out.ctx = new Proxy(state, {
    get(t, k) {
      if (k in t) return t[k];
      if (k === 'fillRect') return () => out.fills++;
      return () => undefined;
    },
    set: (t, k, v) => ((t[k] = v), true),
  }) as unknown as CanvasRenderingContext2D;
  return out;
}

/** Primera fila con la piel de la cabeza. */
function headTop(g: PixelGrid, skin: string): number {
  for (let y = 0; y < g.h; y++) if (g.get(16, y) === skin) return y;
  return -1;
}

describe('rejilla', () => {
  it('shade oscurece hacia el negro y aclara hacia el blanco', () => {
    expect(shade('#808080', 1)).toBe('#000000');
    expect(shade('#808080', -1)).toBe('#ffffff');
    expect(shade('#808080', 0)).toBe('#808080');
  });

  it('no pinta fuera de los bordes', () => {
    const g = new PixelGrid();
    g.set(-1, 0, '#fff');
    g.set(PORTRAIT_PX, 3, '#fff');
    expect(g.data.every((c) => c === null)).toBe(true);
  });
});

describe('retrato', () => {
  it('cada raza da un retrato completo, siempre igual para la misma semilla', () => {
    for (const race of RACES.races) {
      const t = makeTraits(race, 42);
      const a = portraitPixels(t, CLOTHES);
      expect(a.data.every((c) => c !== null)).toBe(true);
      expect(portraitPixels(t, CLOTHES).data).toEqual(a.data);
      // Lleva la ropa de la bandera y la piel.
      expect(a.data).toContain(CLOTHES.main);
      expect(a.data).toContain(t.skin);
      expect(a.data).toContain(t.eyeColor);
    }
  });

  it('las razas más bajas asoman la cabeza más abajo', () => {
    const t = makeTraits(raceOf('human'), 1);
    const tall = portraitPixels({ ...t, height: 1, hair: null }, CLOTHES);
    const short = portraitPixels({ ...t, height: 0.5, hair: null }, CLOTHES);
    expect(headTop(short, t.skin)).toBeGreaterThan(headTop(tall, t.skin));
  });

  it('el número de ojos cambia la cara', () => {
    const t = makeTraits(raceOf('grey'), 3);
    const count = (eyes: number) =>
      portraitPixels({ ...t, eyes }, CLOTHES).data.filter((c) => c === t.eyeColor).length;
    expect(count(3)).toBeGreaterThan(count(2));
    expect(count(4)).toBeGreaterThan(count(2));
  });

  it('una forma de cabeza desconocida usa la redonda', () => {
    expect(headShape('nada')).toBe(HEADS.round);
  });

  it('la ropa sale de los colores de la bandera', () => {
    const civ = {
      race: 'mantis',
      look: 7,
      flag: { pattern: 0, colors: [1, 2] as [number, number] },
    };
    const p = civPortrait(civ);
    expect(p.traits.race).toBe('mantis');
    expect(p.clothes.main).not.toBe(p.clothes.trim);
  });

  it('sin lienzo (en las pruebas) se dibuja píxel a píxel; pequeño, a la mitad', () => {
    const civ = {
      race: 'human',
      look: 5,
      flag: { pattern: 0, colors: [0, 1] as [number, number] },
    };
    const big = fakeCtx();
    drawPortrait(big.ctx, civ, 0, 0);
    const small = fakeCtx();
    drawPortrait(small.ctx, civ, 0, 0, true);
    expect(big.fills).toBe(PORTRAIT_PX * PORTRAIT_PX);
    expect(small.fills).toBe((PORTRAIT_PX / 2) ** 2);
  });
});
