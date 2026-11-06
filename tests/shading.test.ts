// Sombreado por relieve de la superficie (data/tileset.json, shading).
import { describe, expect, it } from 'vitest';
import type { SurfaceLevel } from '../src/rules/surface';
import { TILESET } from '../src/render/pixi/assets/Tileset';
import { levelLight, shadeColor, shadeFactor, shadeMap } from '../src/render/pixi/surface/Shading';

const s = TILESET.shading;

describe('sombreado', () => {
  it('un llano uniforme no cambia de luz', () => {
    expect(shadeFactor('plain', 'plain', s)).toBe(1);
    const flat = shadeMap(new Array<SurfaceLevel>(12).fill('plain'), 4, 3, s);
    expect([...flat].every((f) => f === 1)).toBe(true);
  });

  it('cada nivel tiene su luz: el mar profundo más oscuro, la montaña más clara', () => {
    expect(levelLight('deep', s)).toBeLessThan(levelLight('coast', s));
    expect(levelLight('coast', s)).toBeLessThan(levelLight('plain', s));
    expect(levelLight('plain', s)).toBeLessThan(levelLight('mountain', s));
  });

  it('una ladera que mira a la luz sale más clara que una a la sombra', () => {
    // Más alta que su vecina del noroeste: mira a la luz.
    const lit = shadeFactor('mountain', 'plain', s);
    // Más baja que su vecina del noroeste: queda a la sombra.
    const dark = shadeFactor('plain', 'mountain', s);
    expect(lit).toBeGreaterThan(levelLight('mountain', s));
    expect(dark).toBeLessThan(levelLight('plain', s));
    expect(lit).toBeGreaterThan(dark);
  });

  it('nunca pasa de los topes', () => {
    const steep = { ...s, slope: 5 };
    expect(shadeFactor('mountain', 'deep', steep)).toBe(s.max);
    expect(shadeFactor('deep', 'mountain', steep)).toBe(s.min);
  });

  it('en el mapa usa la vecina del noroeste (con la vuelta en horizontal)', () => {
    // 3 × 2: montaña en (2, 0); la casilla (0, 1) tiene al noroeste la (2, 0) por la vuelta.
    const levels: SurfaceLevel[] = ['plain', 'plain', 'mountain', 'plain', 'plain', 'plain'];
    const f = shadeMap(levels, 3, 2, s);
    expect(f[3]).toBeLessThan(1);
    expect(f[4]).toBe(1);
    // La fila de arriba no tiene noroeste: solo la luz de su nivel.
    expect(f[2]).toBeCloseTo(levelLight('mountain', s), 5);
  });

  it('oscurece y aclara un color canal a canal, con tope', () => {
    expect(shadeColor(0x808080, 0.5)).toBe(0x404040);
    expect(shadeColor(0xf0f0f0, 2)).toBe(0xffffff);
  });
});
