// data/tileset.json (render Pixi de la superficie): todo lo que nombra existe, las hojas están en
// disco con el tamaño que dice, y lo dudoso queda marcado para el diseñador.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import paletteJson from '../data/palette.json';
import surfaceJson from '../data/surface.json';
import { rules } from '../src/rules/config';
import {
  TILESET,
  cellRect,
  nameCell,
  resolveRef,
  tileRefs,
  todoNames,
  validateTileset,
  type TilesetData,
} from '../src/render/pixi/assets/Tileset';

const ctx = {
  roles: new Set(Object.keys(paletteJson.roles)),
  biomes: surfaceJson.biomes.map((b) => b.id),
  stages: Object.keys(surfaceJson.stages),
};

/** Ancho y alto de un PNG, leídos de su cabecera. */
function pngSize(path: string): [number, number] {
  const b = readFileSync(new URL(`../${path}`, import.meta.url));
  return [b.readUInt32BE(16), b.readUInt32BE(20)];
}

const copy = (): TilesetData => JSON.parse(JSON.stringify(TILESET)) as TilesetData;

describe('data/tileset.json', () => {
  it('es válido: nombres que existen, roles de la paleta, todos los biomas y etapas', () => {
    expect(validateTileset(TILESET, ctx)).toEqual([]);
  });

  it('cada hoja está en disco con el tamaño que dice', () => {
    for (const [id, a] of Object.entries(TILESET.atlas)) {
      const [w, h] = pngSize(a.file);
      expect(w, id).toBe(a.margin * 2 + a.cols * a.tile + (a.cols - 1) * a.spacing);
      expect(h, id).toBe(a.margin * 2 + a.rows * a.tile + (a.rows - 1) * a.spacing);
    }
  });

  it('la hoja de Kenney lleva su licencia al lado', () => {
    const license = readFileSync(
      new URL('../art/kenney-1bit/License.txt', import.meta.url),
      'utf8',
    );
    expect(license).toMatch(/CC0/);
  });

  it('el zoom más cercano de la superficie mide lo mismo que un tile de Kenney', () => {
    expect(rules.surface.zoomCells.at(-1)).toBe(TILESET.atlas.kenney!.tile);
  });

  it('lo dudoso está marcado con todo para el diseñador', () => {
    const todo = todoNames(TILESET);
    expect(todo.length).toBeGreaterThan(0);
    expect(todo).not.toContain('tree_1');
  });
});

describe('lectura del tileset', () => {
  it('una casilla de Kenney es su rectángulo en la hoja (16 px y 1 de separación)', () => {
    const kenney = TILESET.atlas.kenney!;
    expect(cellRect(kenney, 0, 0)).toEqual({ x: 0, y: 0, w: 16, h: 16 });
    expect(cellRect(kenney, 2, 1)).toEqual({ x: 34, y: 17, w: 16, h: 16 });
  });

  it('un nombre da su casilla, también los marcados con todo', () => {
    expect(nameCell(TILESET, 'tree_1')).toEqual([0, 1]);
    expect(nameCell(TILESET, 'rock_small')).toEqual([19, 4]);
    expect(nameCell(TILESET, 'no_existe')).toBeNull();
  });

  it('las referencias con * cogen todos los nombres que empiezan así', () => {
    expect(resolveRef(TILESET, 'kenney:road_*').sort()).toEqual([
      'road_corner',
      'road_cross',
      'road_h',
      'road_v',
    ]);
    expect(resolveRef(TILESET, 'kenney:tree_1')).toEqual(['tree_1']);
    expect(tileRefs(TILESET)).toContain('terrain:foam_*');
  });
});

describe('validateTileset avisa de', () => {
  it('un tile que no está en names', () => {
    const t = copy();
    t.biomes.grass!.props.push('kenney:arbolito');
    expect(validateTileset(t, ctx).join()).toMatch(/kenney:arbolito/);
  });

  it('un color que no es un rol de la paleta', () => {
    const t = copy();
    t.biomes.grass!.fill = '#00ff00';
    expect(validateTileset(t, ctx).join()).toMatch(/no está en la paleta/);
  });

  it('un bioma que falta o que sobra', () => {
    const t = copy();
    delete t.biomes.snow;
    t.biomes.inventado = { fill: 'biome.grass', props: [], propDensity: 0 };
    const errors = validateTileset(t, ctx).join();
    expect(errors).toMatch(/falta el bioma «snow»/);
    expect(errors).toMatch(/«inventado» no está en surface.json/);
  });

  it('una casilla fuera de la hoja y una densidad imposible', () => {
    const t = copy();
    t.names.tree_1 = [60, 1];
    t.biomes.grass!.propDensity = 2;
    const errors = validateTileset(t, ctx).join();
    expect(errors).toMatch(/fuera de la hoja/);
    expect(errors).toMatch(/propDensity/);
  });
});
