// El botón de cerrar es solo el dibujo de la X: ninguno lleva además texto.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const path = join(dir, f);
    if (statSync(path).isDirectory()) return sources(path);
    return path.endsWith('.ts') ? [path] : [];
  });
}

describe('botón de cerrar', () => {
  it('ningún botón con el icono close lleva texto', () => {
    const withLabel = sources('src/render').filter((f) =>
      /icon:\s*'close'\s*,\s*label/.test(readFileSync(f, 'utf8')),
    );
    expect(withLabel).toEqual([]);
  });
});
