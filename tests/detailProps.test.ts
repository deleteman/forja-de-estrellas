// Objetos a color del suelo a 48 px (fase 11, paso 3 de docs/fases/fase-11-suelo48.md): cada objeto
// de la naturaleza que nombra data/tileset.json tiene su dibujo en art/terreno/objetos/, cabe en una
// casilla, solo usa colores de la paleta y se coloca con la base abajo.
import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import paletteJson from '../data/palette.json';
import { TILESET, resolveRef } from '../src/render/pixi/assets/Tileset';
import {
  BASE_LIFT,
  OBJECTS_DIR,
  objectName,
  objectOnScreen,
  objectRect,
  propSpot,
} from '../src/render/pixi/surface/detailProps';
import { rules } from '../src/rules/config';

const { PNG } = createRequire(import.meta.url)('pngjs') as {
  PNG: { sync: { read(b: Buffer): { width: number; height: number; data: Buffer } } };
};

const DIR = new URL(`../${OBJECTS_DIR}`, import.meta.url);
const FILES = readdirSync(DIR).filter((f) => f.endsWith('.png'));
const read = (f: string) => PNG.sync.read(readFileSync(new URL(f, DIR)));
const OUTLINE = '2a1c1e';

/** Lo que pone la naturaleza (no lo construido ni los caminos): biomas, cultivos, puertos y restos. */
function natureNames(): string[] {
  const refs = [
    ...Object.values(TILESET.biomes).flatMap((b) => b.props),
    ...[TILESET.life.crops].flat(),
    ...['port', 'boat', 'ruins', 'crater'].flatMap((c) => TILESET.cities[c] ?? []),
    ...[TILESET.effects.volcano].flat(),
  ].filter((r): r is string => typeof r === 'string');
  return [...new Set(refs.flatMap((r) => resolveRef(TILESET, r)))].sort();
}

describe('objetos a color a 48 px', () => {
  it('todo objeto de la naturaleza de tileset.json tiene su dibujo', () => {
    const have = new Set(FILES.map((f) => f.slice(0, -4)));
    expect(natureNames().filter((n) => !have.has(n))).toEqual([]);
  });

  it('cada dibujo es un nombre de tileset.json `names`', () => {
    expect(FILES.map((f) => f.slice(0, -4)).filter((n) => !TILESET.names[n])).toEqual([]);
  });

  it('caben en una casilla de 48 y la base está abajo (como mucho BASE_LIFT filas vacías)', () => {
    for (const f of FILES) {
      const im = read(f);
      expect(im.width, f).toBeLessThanOrEqual(48);
      expect(im.height, f).toBeLessThanOrEqual(48);
      let last = -1;
      for (let y = 0; y < im.height; y++) {
        for (let x = 0; x < im.width; x++) {
          if (im.data[(y * im.width + x) * 4 + 3]! >= 128) last = y;
        }
      }
      expect(im.height - 1 - last, f).toBeLessThanOrEqual(BASE_LIFT);
    }
  });

  it('solo colores de la paleta y el contorno, sin medias transparencias', () => {
    const allowed = new Set([
      ...Object.values(paletteJson.colors).map((h) => h.slice(1).toLowerCase()),
      OUTLINE,
    ]);
    for (const f of FILES) {
      const im = read(f);
      const bad = new Set<string>();
      for (let i = 0; i < im.data.length; i += 4) {
        const a = im.data[i + 3]!;
        if (a === 0) continue;
        const hex = [0, 1, 2].map((c) => im.data[i + c]!.toString(16).padStart(2, '0')).join('');
        if (a !== 255 || !allowed.has(hex)) bad.add(`${hex}/${a}`);
      }
      expect([...bad], f).toEqual([]);
    }
  });

  it('el nombre sale de la ruta de su PNG', () => {
    expect(objectName('../../../../art/terreno/objetos/tree_1.png')).toBe('tree_1');
    expect(objectName('../../art/terreno/objetos/sub/x.png')).toBeNull();
    expect(objectName('../../art/terreno/biomas.png')).toBeNull();
  });

  it('centrado a lo ancho, base BASE_LIFT por encima del borde y nunca fuera por arriba', () => {
    expect(propSpot(28, 34, 48)).toEqual({ x: 10, y: 48 - 34 - BASE_LIFT });
    expect(propSpot(48, 48, 48)).toEqual({ x: 0, y: 0 });
    const tallest = propSpot(48, 46, 48);
    expect(tallest.y + 46).toBe(48 - BASE_LIFT);
  });

  it('en pantalla (el barco) va en el mismo sitio que en el horneado, escalado a la casilla', () => {
    expect(objectRect(28, 30, 48, 100, 200, 48)).toEqual({ x: 110, y: 216, w: 28, h: 30 });
    expect(objectRect(28, 30, 48, 0, 0, 96)).toEqual({ x: 20, y: 32, w: 56, h: 60 });
  });

  it('el objeto a color sale en pantalla cuando empieza a verse el suelo a 48 px', () => {
    const { fadeFrom } = rules.surface.lod.detail;
    expect(objectOnScreen(fadeFrom, fadeFrom)).toBe(false);
    expect(objectOnScreen(fadeFrom + 1, fadeFrom)).toBe(true);
    expect(objectOnScreen(16, fadeFrom)).toBe(false);
  });
});
