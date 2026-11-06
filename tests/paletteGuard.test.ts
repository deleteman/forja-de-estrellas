// Guardiana de la paleta: en src/render/pixi ningún color se escribe a mano. Todos salen de
// data/palette.json por su rol (assets/Palette.ts es el único que sabe de hex).
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = new URL('../src/render/pixi', import.meta.url).pathname;
const ALLOWED = new Set(['assets/Palette.ts']);
const COLOR = /#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b|0x[0-9a-fA-F]{6}\b|\brgba?\s*\(/;

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : path.endsWith('.ts') ? [path] : [];
  });
}

/** Líneas con un literal de color, como «archivo:línea». */
export function colorLiterals(path: string, text: string): string[] {
  return text
    .split('\n')
    .flatMap((line, i) => (COLOR.test(line) ? [`${path}:${i + 1}: ${line.trim()}`] : []));
}

describe('guardiana de la paleta', () => {
  it('src/render/pixi no tiene colores escritos a mano fuera de Palette.ts', () => {
    const found = files(ROOT)
      .filter((f) => !ALLOWED.has(relative(ROOT, f)))
      .flatMap((f) => colorLiterals(relative(ROOT, f), readFileSync(f, 'utf8')));
    expect(found).toEqual([]);
  });

  it('reconoce cada forma de escribir un color', () => {
    expect(colorLiterals('x', "const a = '#ff00aa';")).toHaveLength(1);
    expect(colorLiterals('x', "const a = '#fff';")).toHaveLength(1);
    expect(colorLiterals('x', 'const a = 0xff00aa;')).toHaveLength(1);
    expect(colorLiterals('x', "const a = 'rgb(1, 2, 3)';")).toHaveLength(1);
    expect(colorLiterals('x', "const a = 'rgba(1, 2, 3, 0.5)';")).toHaveLength(1);
    expect(colorLiterals('x', "PALETTE.color('star.red')")).toEqual([]);
  });
});
