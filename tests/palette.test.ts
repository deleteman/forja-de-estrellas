// Paleta del render nuevo (data/palette.json): 32 colores válidos, roles que existen y el ajuste de
// los colores del diseñador al más cercano.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import paletteJson from '../data/palette.json';
import stars from '../data/stars.json';
import surface from '../data/surface.json';
import names from '../data/names.json';
import {
  PALETTE,
  PALETTE_SIZE,
  Palette,
  colorDistance,
  hexToNumber,
  paletteCollisions,
  validatePalette,
  type PaletteData,
} from '../src/render/pixi/assets/Palette';

const data = paletteJson as PaletteData;

/** Claves de un bloque del JSON tal como están escritas (JSON.parse se come las repetidas). */
function rawKeys(block: string): string[] {
  const text = readFileSync(new URL('../data/palette.json', import.meta.url), 'utf8');
  const start = text.indexOf(`"${block}"`);
  const body = text.slice(text.indexOf('{', start), text.indexOf('}', start));
  return [...body.matchAll(/"([^"]+)"\s*:/g)].map((m) => m[1]!);
}

describe('data/palette.json', () => {
  it('es válida: 32 colores, hex #rrggbb, sin repetir, roles que existen', () => {
    expect(validatePalette(data)).toEqual([]);
    expect(Object.keys(data.colors)).toHaveLength(PALETTE_SIZE);
  });

  it('no repite nombres de color ni de rol en el archivo', () => {
    const colors = rawKeys('colors');
    const roles = rawKeys('roles');
    expect(colors).toHaveLength(PALETTE_SIZE);
    expect(new Set(colors).size).toBe(colors.length);
    expect(new Set(roles).size).toBe(roles.length);
  });

  it('tiene roles de cada grupo y los seis colores de estrella', () => {
    for (const group of [
      'ui',
      'space',
      'star',
      'gas',
      'biome',
      'water',
      'relief',
      'night',
      'flag',
    ]) {
      expect(
        Object.keys(data.roles).some((r) => r.startsWith(`${group}.`)),
        group,
      ).toBe(true);
    }
    for (const c of ['maroon', 'red', 'orange', 'yellow', 'white', 'blue']) {
      expect(PALETTE.hasRole(`star.${c}`), c).toBe(true);
    }
  });
});

describe('validatePalette', () => {
  const ok = (): PaletteData => JSON.parse(JSON.stringify(data)) as PaletteData;

  it('se queja si no hay 32 colores', () => {
    const p = ok();
    delete p.colors.white;
    p.roles = {};
    expect(validatePalette(p).join()).toMatch(/31 colores/);
  });

  it('se queja de un hex mal escrito y de un color repetido', () => {
    const p = ok();
    p.colors.white = '#fff';
    expect(validatePalette(p).join()).toMatch(/no es un hex/);
    const q = ok();
    q.colors.white = q.colors.void!;
    expect(validatePalette(q).join()).toMatch(/repite/);
  });

  it('se queja de un rol que apunta a un color que no existe', () => {
    const p = ok();
    p.roles['star.red'] = 'rojísimo';
    expect(validatePalette(p).join()).toMatch(/star\.red/);
  });

  it('la clase no acepta una paleta mala', () => {
    const p = ok();
    p.colors.white = 'blanco';
    expect(() => new Palette(p)).toThrow(/no válida/);
  });
});

describe('Palette', () => {
  it('da el color de un rol como número', () => {
    expect(PALETTE.color('star.white')).toBe(hexToNumber(data.colors.white!));
    expect(PALETTE.color('water.deep')).toBe(hexToNumber(data.colors.navy!));
  });

  it('un rol desconocido es un error, no un color inventado', () => {
    expect(() => PALETTE.color('star.verde')).toThrow(/star\.verde/);
  });

  it('un color de la paleta se ajusta a sí mismo', () => {
    for (const [name, hex] of Object.entries(data.colors)) {
      expect(PALETTE.nearestName(hex)).toBe(name);
    }
  });

  it('un color cercano se ajusta al de la paleta más parecido', () => {
    expect(PALETTE.nearestName('#fefefe')).toBe('white');
    expect(PALETTE.nearestName('#000000')).toBe('void');
    expect(PALETTE.snap('#e43b45')).toBe(hexToNumber(data.colors.red!));
  });

  it('la distancia es cero solo entre colores iguales y simétrica', () => {
    const a = hexToNumber('#123456');
    const b = hexToNumber('#654321');
    expect(colorDistance(a, a)).toBe(0);
    expect(colorDistance(a, b)).toBeGreaterThan(0);
    expect(colorDistance(a, b)).toBe(colorDistance(b, a));
  });

  it('da los 32 valores para el filtro de paleta', () => {
    expect(PALETTE.values).toHaveLength(PALETTE_SIZE);
    expect(new Set(PALETTE.values).size).toBe(PALETTE_SIZE);
  });
});

describe('colores del diseñador ajustados a la paleta', () => {
  it('cada tipo de estrella sigue teniendo su propio color', () => {
    const types = Object.fromEntries(Object.entries(stars.types).map(([k, v]) => [k, v.color]));
    expect(paletteCollisions(PALETTE, types)).toEqual([]);
  });

  it('paletteCollisions agrupa lo que acaba en el mismo color', () => {
    expect(paletteCollisions(PALETTE, { a: '#ffffff', b: '#fefefe', c: '#000000' })).toEqual([
      ['a', 'b'],
    ]);
  });

  it('avisa de los biomas y las banderas que dejan de distinguirse', () => {
    const biomes = Object.fromEntries(surface.biomes.map((b) => [b.id, b.color]));
    const flags = Object.fromEntries(names.palette.map((hex, i) => [`bandera ${i}`, hex]));
    for (const [what, entries] of [
      ['biomas', biomes],
      ['banderas', flags],
    ] as const) {
      const groups = paletteCollisions(PALETTE, entries);
      if (groups.length) {
        console.warn(
          `Paleta: ${what} con el mismo color: ${groups.map((g) => g.join('/')).join(', ')}`,
        );
      }
      for (const g of groups) expect(g.length).toBeGreaterThan(1);
    }
  });
});
