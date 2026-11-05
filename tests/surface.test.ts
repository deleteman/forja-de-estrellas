// Superficie de un planeta (fase 5): mapa con semilla, mar según la barra de agua y biomas.
import { describe, expect, it } from 'vitest';
import { rules } from '../src/rules/config';
import {
  LAND,
  SEA,
  SURFACE,
  biomeIndex,
  generateSurface,
  latitude,
  seaFractionForWater,
  seaShare,
  surfaceHeights,
  tileTemp,
  waterForSeaFraction,
  type SurfaceInput,
  type SurfaceMap,
} from '../src/rules/surface';

const s = rules.surface;
const ocean: SurfaceInput = {
  seed: 1234,
  planetId: 7,
  type: 'ocean',
  cls: 'rocky',
  tempK: 278,
  water: 0.12,
};

function idsIn(map: SurfaceMap, rows?: number[]): Set<string> {
  const out = new Set<string>();
  for (let k = 0; k < map.biome.length; k++) {
    if (rows && !rows.includes(Math.floor(k / map.cols))) continue;
    out.add(SURFACE.biomes[map.biome[k]!]!.id);
  }
  return out;
}

describe('data/surface.json', () => {
  it('cada bioma tiene id único, nombre y color', () => {
    const ids = SURFACE.biomes.map((b) => b.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const b of SURFACE.biomes) {
      expect(b.label).toBeTruthy();
      expect(b.color).toMatch(/^#[0-9a-f]{6}$/i);
      if (b.tempK) expect(b.tempK[0]).toBeLessThan(b.tempK[1]);
    }
  });

  it('hay un bioma natural para tierra y otro para mar que encajan siempre', () => {
    const catchAll = (sea: boolean) =>
      SURFACE.biomes.some(
        (b) =>
          b.natural !== false &&
          (b.sea === undefined || b.sea === sea) &&
          !b.types &&
          !b.tempK &&
          b.minHeight === undefined &&
          b.maxHeight === undefined &&
          b.maxWater === undefined,
      );
    expect(catchAll(true)).toBe(true);
    expect(catchAll(false)).toBe(true);
  });

  it('los gigantes tienen colores de banda', () => {
    expect(SURFACE.bands.gas_giant?.length).toBeGreaterThan(1);
    expect(SURFACE.bands.ice_giant?.length).toBeGreaterThan(1);
  });
});

describe('alturas con semilla', () => {
  it('la misma semilla y el mismo planeta dan siempre el mismo mapa', () => {
    expect(surfaceHeights(5, 3, s)).toEqual(surfaceHeights(5, 3, s));
    expect(generateSurface(ocean, s)).toEqual(generateSurface(ocean, s));
  });

  it('otro planeta u otra semilla dan otro mapa', () => {
    expect(surfaceHeights(5, 3, s)).not.toEqual(surfaceHeights(5, 4, s));
    expect(surfaceHeights(5, 3, s)).not.toEqual(surfaceHeights(6, 3, s));
  });

  it('las alturas van de 0 a 1 y la rejilla tiene cols × rows casillas', () => {
    const h = surfaceHeights(9, 1, s);
    expect(h.length).toBe(s.cols * s.rows);
    expect(Math.min(...h)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...h)).toBeLessThanOrEqual(1);
  });
});

describe('el mar sigue a la barra de agua', () => {
  it('la fracción de mar es la que pide la barra de agua', () => {
    for (const water of [0, 0.02, 0.05, 0.1, 0.2, 0.5]) {
      const map = generateSurface({ ...ocean, water }, s);
      expect(seaShare(map)).toBeCloseTo(seaFractionForWater(water, s), 2);
    }
  });

  it('más agua es más mar, sin agua no hay mar y nunca todo es mar', () => {
    expect(seaFractionForWater(0, s)).toBe(0);
    expect(seaFractionForWater(0.05, s)).toBeLessThan(seaFractionForWater(0.1, s));
    expect(seaFractionForWater(5, s)).toBeLessThanOrEqual(s.maxSea);
  });

  it('un oceánico (agua ≥ oceanWater) tiene más mar que tierra', () => {
    expect(seaFractionForWater(rules.planets.oceanWater, s)).toBeGreaterThan(0.5);
  });

  it('waterForSeaFraction es la inversa', () => {
    for (const f of [0, 0.1, 0.4, 0.6, 0.9]) {
      expect(seaFractionForWater(waterForSeaFraction(f, s), s)).toBeCloseTo(f, 6);
    }
  });

  it('hundir casillas añade justo ese mar y el resto del mapa no se mueve', () => {
    const base = generateSurface(ocean, s);
    const land: number[] = [];
    for (let k = 0; k < base.rel.length && land.length < 30; k++)
      if (base.rel[k]! >= 0) land.push(k);
    const edits = Object.fromEntries(land.map((k) => [k, SEA]));
    // Con la barra de agua recalculada desde el mapa editado, el mar de fuera queda igual.
    const sunk = generateSurface({ ...ocean, edits }, s);
    const water = waterForSeaFraction((base.seaCount + land.length) / base.rel.length, s);
    const after = generateSurface({ ...ocean, water, edits }, s);
    expect(after.seaCount).toBe(base.seaCount + land.length);
    for (const k of land) expect(after.rel[k]).toBeLessThan(0);
    let changed = 0;
    for (let k = 0; k < base.rel.length; k++) {
      if (!(k in edits) && base.rel[k]! < 0 !== after.rel[k]! < 0) changed++;
    }
    expect(changed).toBe(0);
    // Sin recalcular la barra, el mar total se mantiene y baja por otro lado.
    expect(sunk.seaCount).toBe(base.seaCount);
  });

  it('subir tierra deja la casilla fuera del agua', () => {
    const base = generateSurface(ocean, s);
    const k = base.rel.findIndex((r) => r < 0);
    const raised = generateSurface({ ...ocean, edits: { [k]: LAND } }, s);
    expect(raised.rel[k]).toBeGreaterThanOrEqual(0);
  });

  it('un bioma pintado se queda en su casilla', () => {
    const base = generateSurface(ocean, s);
    const k = base.rel.findIndex((r) => r >= 0);
    const painted = generateSurface({ ...ocean, edits: { [k]: 'volcano' } }, s);
    expect(painted.biome[k]).toBe(biomeIndex('volcano'));
    expect(painted.rel[k]).toBeGreaterThan(0.2);
  });
});

describe('biomas por temperatura y latitud', () => {
  it('hace más frío en los polos y en las montañas', () => {
    expect(tileTemp(278, 1, 0, s)).toBeLessThan(tileTemp(278, 0, 0, s));
    expect(tileTemp(278, 0, 0.3, s)).toBeLessThan(tileTemp(278, 0, 0, s));
    expect(latitude(0, 48)).toBeGreaterThan(0.95);
    expect(latitude(24, 48)).toBeLessThan(0.05);
  });

  it('un mundo de lava no tiene bosque, ni pasto, ni mar de agua', () => {
    const map = generateSurface({ ...ocean, type: 'lava', tempK: 600, water: 0.1 }, s);
    const ids = idsIn(map);
    expect(ids.has('lava')).toBe(true);
    for (const id of ['forest', 'grass', 'sea', 'deep_sea', 'snow'])
      expect(ids.has(id)).toBe(false);
  });

  it('un planeta templado tiene casquetes en los polos y no en el ecuador', () => {
    const map = generateSurface(ocean, s);
    const poles = idsIn(map, [0, 1, s.rows - 2, s.rows - 1]);
    expect(poles.has('snow') || poles.has('sea_ice')).toBe(true);
    const equator = idsIn(map, [s.rows / 2 - 1, s.rows / 2]);
    expect(equator.has('snow') || equator.has('sea_ice')).toBe(false);
  });

  it('una bola de nieve está helada entera', () => {
    const map = generateSurface({ ...ocean, type: 'snowball', tempK: 150 }, s);
    const ids = idsIn(map);
    expect(ids.has('sea')).toBe(false);
    expect(ids.has('deep_sea')).toBe(false);
    expect(ids.has('sea_ice')).toBe(true);
  });

  it('la vida trae el bosque: un planeta sin pintar no tiene bosque ni pasto', () => {
    const ids = idsIn(generateSurface(ocean, s));
    expect(ids.has('forest')).toBe(false);
    expect(ids.has('grass')).toBe(false);
  });

  it('un gigante es de bandas, sin tierra ni mar', () => {
    const map = generateSurface({ ...ocean, type: 'gas_giant', cls: 'giant' }, s);
    expect(map.banded).toBe(true);
    expect(map.seaCount).toBe(0);
    expect(Math.max(...map.biome)).toBeLessThan(SURFACE.bands.gas_giant!.length);
  });
});
