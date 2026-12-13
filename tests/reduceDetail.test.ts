// Los horneados de lejos (16, 8 y 4 px por casilla) salen de reducir las hojas del suelo a 48 px
// (fase 11, docs/fases/fase-11-suelo48.md §3): un solo dibujo a varios tamaños. La reducción no
// pierde las líneas finas, no mezcla colores (se quedan los de la paleta) y la costa no engorda.
import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import paletteJson from '../data/palette.json';
import type { Rgba } from '../src/render/pixi/assets/detailSheets';
import {
  DETAIL_SHARE,
  lineShare,
  needOn,
  reduceColor,
  reduceFactor,
  reduceMask,
} from '../src/render/pixi/assets/reduceDetail';
import { OBJECTS_DIR, objectOnScreen } from '../src/render/pixi/surface/detailProps';
import { rules } from '../src/rules/config';

const { PNG } = createRequire(import.meta.url)('pngjs') as {
  PNG: { sync: { read(b: Buffer): { width: number; height: number; data: Buffer } } };
};

function png(url: URL): Rgba {
  const im = PNG.sync.read(readFileSync(url));
  return { rgba: new Uint8ClampedArray(im.data), width: im.width, height: im.height };
}

/** Una imagen de texto: '.' vacío y cualquier otra letra, un color fijo por letra. */
function img(rows: string[]): Rgba {
  const width = rows[0]!.length;
  const height = rows.length;
  const rgba = new Uint8ClampedArray(width * height * 4);
  rows.forEach((r, y) =>
    [...r].forEach((ch, x) => {
      if (ch === '.') return;
      const o = (y * width + x) * 4;
      rgba.set([ch.charCodeAt(0), 0, 0, 255], o);
    }),
  );
  return { rgba, width, height };
}

/** Una imagen como texto: '.' vacío y la letra de su color. */
function text(r: Rgba): string[] {
  const out: string[] = [];
  for (let y = 0; y < r.height; y++) {
    let line = '';
    for (let x = 0; x < r.width; x++) {
      const o = (y * r.width + x) * 4;
      line += r.rgba[o + 3]! ? String.fromCharCode(r.rgba[o]!) : '.';
    }
    out.push(line);
  }
  return out;
}

const SIZES = rules.surface.lod.bakeCells.filter((px) => px >= rules.surface.lod.layers.edges);

describe('reducir las hojas de 48 px', () => {
  it('cada horneado con bordes tiene un factor exacto (la casilla no queda cortada)', () => {
    for (const px of SIZES) {
      const f = reduceFactor(48, px);
      expect(48 % f, `${px}`).toBe(0);
      expect(48 / f, `${px}`).toBe(px);
    }
    expect(reduceFactor(48, 48)).toBe(1);
    expect(reduceFactor(48, 64)).toBe(1);
  });

  it('una máscara se enciende con su parte del bloque, en blanco', () => {
    const mask = img(['aa.', 'a..', '...']);
    expect(text(reduceMask(mask, 3, 1 / 3))).toEqual(['ÿ']);
    expect(text(reduceMask(mask, 3, 0.5))).toEqual(['.']);
    expect(needOn(9, 1 / 3)).toBe(3);
    expect(needOn(9, 0.5)).toBe(5);
  });

  it('una línea de un texel que cruza el bloque no se pierde en lo fino (biomas, olas)', () => {
    const line = img(['a..', 'a..', 'a..', 'a..', 'a..', 'a..']);
    expect(text(reduceMask(line, 3, lineShare(3)))).toEqual(['ÿ', 'ÿ']);
    const wide = img(Array.from({ length: 6 }, () => '..a...'));
    expect(text(reduceMask(wide, 6, lineShare(6)))).toEqual(['ÿ']);
    // Un texel suelto no basta.
    expect(text(reduceMask(img(['a..', '...', '...']), 3, lineShare(3)))).toEqual(['.']);
  });

  it('la costa no engorda: los bordes se encienden con la mitad', () => {
    expect(DETAIL_SHARE.edges).toBe(0.5);
    for (const px of SIZES) expect(lineShare(48 / px)).toBeLessThan(DETAIL_SHARE.edges);
  });

  it('a color: contorno en el borde de la silueta y dentro el color que más se repite sin él', () => {
    // 9 × 9 → 3 × 3. «A» es el contorno (el más oscuro): rodea el dibujo y llena más de la mitad
    // del bloque del centro, que aun así toma su relleno «c» (si no, el trigo quedaba negro).
    const obj = img([
      'AAAAAAAAA',
      'AbbbbbbbA',
      'AbbbbbbbA',
      'AbbAAAbbA',
      'AbbAAcbbA',
      'AbbccbbbA',
      'AbbbbbbbA',
      'AbbbbbbbA',
      'AAAAAAAAA',
    ]);
    expect(text(reduceColor(obj, 3, DETAIL_SHARE.objects))).toEqual(['AAA', 'AcA', 'AAA']);
    // Dos bloques de colores distintos: cada uno con el suyo, nunca una mezcla.
    const plain = img(['bbbcc', 'bbbcc', 'bbbcc']);
    expect(text(reduceColor(plain, 3, DETAIL_SHARE.objects))).toEqual(['bc']);
  });

  it('un objeto que no mide un múltiplo del factor guarda su último bloque cortado', () => {
    const obj = img(['aaaa', 'aaaa']);
    const r = reduceColor(obj, 3, DETAIL_SHARE.objects);
    expect([r.width, r.height]).toEqual([2, 1]);
    expect(text(r)).toEqual(['aa']);
  });

  it('los objetos reducidos solo usan colores de la paleta y el contorno', () => {
    const allowed = new Set([
      ...Object.values(paletteJson.colors).map((h) => h.slice(1).toLowerCase()),
      '2a1c1e',
    ]);
    const dir = new URL(`../${OBJECTS_DIR}`, import.meta.url);
    for (const f of readdirSync(dir).filter((x) => x.endsWith('.png'))) {
      const src = png(new URL(f, dir));
      for (const px of SIZES) {
        const r = reduceColor(src, reduceFactor(48, px), DETAIL_SHARE.objects);
        let lit = 0;
        for (let i = 0; i < r.rgba.length; i += 4) {
          if (!r.rgba[i + 3]) continue;
          lit++;
          const hex = [0, 1, 2].map((c) => r.rgba[i + c]!.toString(16).padStart(2, '0')).join('');
          expect(allowed.has(hex), `${f} a ${px}: ${hex}`).toBe(true);
        }
        // Se sigue viendo algo a 8 px o más (a 4 los objetos no se hornean).
        if (px >= rules.surface.lod.layers.tiles) expect(lit, `${f} a ${px}`).toBeGreaterThan(0);
      }
    }
  });

  it('cada bioma conserva su dibujo a 16 y a 8 px (sin quedarse vacío ni lleno)', () => {
    const biomes = png(new URL('../art/terreno/biomas.png', import.meta.url));
    for (const px of SIZES.filter((s) => s >= rules.surface.lod.layers.tiles)) {
      const f = reduceFactor(48, px);
      const r = reduceMask(biomes, f, lineShare(f));
      const cols = r.width / px;
      const rows = r.height / px;
      let drawn = 0;
      for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) {
          let n = 0;
          for (let y = 0; y < px; y++)
            for (let x = 0; x < px; x++)
              if (r.rgba[((row * px + y) * r.width + col * px + x) * 4 + 3]) n++;
          expect(n, `bioma ${row}, columna ${col} a ${px}`).toBeLessThan(px * px);
          if (n > 0) drawn++;
        }
      }
      // Casi todos los dibujos siguen viéndose (alguna luz muy fina puede desaparecer).
      expect(drawn / (cols * rows), `a ${px}`).toBeGreaterThan(0.8);
    }
  });

  it('el barco (lo que se mueve) va a color desde que el suelo lleva objetos', () => {
    const { tiles } = rules.surface.lod.layers;
    expect(objectOnScreen(tiles, tiles)).toBe(true);
    expect(objectOnScreen(tiles - 1, tiles)).toBe(false);
  });
});
