// Volcanes que parecen volcanes (fase 9): cada mancha de casillas de volcán es una sola montaña con
// cima, cráter, coladas y luz del noroeste; el humo y el brillo salen solo de la cima, y en Pixi el
// icono del volcán va solo en la cima.
import { describe, expect, it } from 'vitest';
import { rules } from '../src/rules/config';
import { COMPOSITION_LENGTH } from '../src/rules/groups';
import { SURFACE, brushTiles, type SurfaceMap } from '../src/rules/surface';
import { LIFE_LOOK } from '../src/rules/surfaceLife';
import { PALETTE } from '../src/render/pixi/assets/Palette';
import { TILESET } from '../src/render/pixi/assets/Tileset';
import { tileLooks } from '../src/render/pixi/surface/tileLooks';
import { smokePuffs, volcano } from '../src/render/surface/volcano';
import { PART, volcanoColor, volcanoShape } from '../src/render/surface/volcanoShape';
import { sceneOf } from '../src/render/surfaceScene';
import { formPlanets } from '../src/sim/planets';
import { paintSurface } from '../src/sim/surfaceEdit';
import { addStar, createWorld, drainEvents } from '../src/sim/world';

const V = SURFACE.biomes.findIndex((b) => b.id === 'volcano');
const G = SURFACE.biomes.findIndex((b) => b.id === 'grass');
const COLS = 40;
const ROWS = 30;
const at = (x: number, y: number) => y * COLS + x;

function map(tiles: number[]): Pick<SurfaceMap, 'cols' | 'rows' | 'biome'> {
  const biome = new Uint8Array(COLS * ROWS).fill(G);
  for (const k of tiles) biome[k] = V;
  return { cols: COLS, rows: ROWS, biome };
}

describe('forma de un volcán', () => {
  const disc = brushTiles(at(20, 15), 6, COLS, ROWS);
  const shape = volcanoShape(map(disc));
  const v = shape.volcanoes[0]!;

  it('una mancha es una sola montaña con la cima en el medio', () => {
    expect(shape.volcanoes).toHaveLength(1);
    expect(v.tiles).toBe(disc.length);
    const sx = v.summit % COLS;
    const sy = Math.floor(v.summit / COLS);
    expect(Math.hypot(sx - 20, sy - 15)).toBeLessThanOrEqual(1.5);
    expect(shape.rise[v.summit]).toBe(1);
  });

  it('sube del borde a la cima', () => {
    const edge = disc.find((k) => k % COLS === 20 - 6 || k % COLS === 20 + 6)!;
    expect(shape.rise[edge]!).toBeLessThan(0.3);
    expect(shape.rise[at(20, 13)]!).toBeGreaterThan(shape.rise[at(20, 11)]!);
  });

  it('la cima tiene cráter de lava con borde, y la ladera no es lava', () => {
    expect(shape.part[v.summit]).toBe(PART.lava);
    expect(disc.some((k) => shape.part[k] === PART.rim)).toBe(true);
    const slope = disc.filter((k) => shape.part[k] === PART.slope);
    expect(slope.length).toBeGreaterThan(disc.length / 2);
  });

  it('hay coladas que bajan de la cima hasta el pie', () => {
    const flows = disc.filter((k) => shape.part[k] === PART.flow || shape.part[k] === PART.crust);
    expect(flows.length).toBeGreaterThan(0);
    expect(flows.some((k) => shape.rise[k]! <= 1 / v.height + 1e-6)).toBe(true);
    // Una colada fresca (la primera) y las demás enfriadas.
    expect(disc.some((k) => shape.part[k] === PART.flow)).toBe(true);
  });

  it('la ladera del noroeste está a la luz y la del sureste a la sombra', () => {
    expect(shape.lit[at(17, 12)]!).toBeGreaterThan(0);
    expect(shape.lit[at(23, 18)]!).toBeLessThan(0);
    const lit = volcanoColor(
      { ...shape, part: new Uint8Array(shape.part).fill(PART.slope) },
      at(17, 12),
    )!;
    const dark = volcanoColor(
      { ...shape, part: new Uint8Array(shape.part).fill(PART.slope) },
      at(23, 18),
    )!;
    const sum = (hex: string) =>
      [1, 3, 5].reduce((s, i) => s + parseInt(hex.slice(i, i + 2), 16), 0);
    expect(sum(lit)).toBeGreaterThan(sum(dark));
  });

  it('dos manchas separadas son dos volcanes; una que cruza el borde del mapa, uno', () => {
    expect(
      volcanoShape(
        map([...brushTiles(at(8, 8), 2, COLS, ROWS), ...brushTiles(at(30, 20), 2, COLS, ROWS)]),
      ).volcanoes,
    ).toHaveLength(2);
    expect(volcanoShape(map(brushTiles(at(0, 15), 3, COLS, ROWS))).volcanoes).toHaveLength(1);
  });

  it('un volcán de una casilla es su propia cima de lava', () => {
    const one = volcanoShape(map([at(5, 5)]));
    expect(one.volcanoes).toEqual([{ summit: at(5, 5), tiles: 1, height: 1 }]);
    expect(one.part[at(5, 5)]).toBe(PART.lava);
  });

  it('el humo crece con el volcán, hasta 6 bocanadas', () => {
    expect(smokePuffs(1)).toBe(3);
    expect(smokePuffs(v.height)).toBeGreaterThan(smokePuffs(1));
    expect(smokePuffs(50)).toBe(6);
  });
});

describe('volcán pintado en un planeta', () => {
  const world = createWorld(rules, 9);
  const composition = new Array<number>(COMPOSITION_LENGTH).fill(0);
  composition[0] = 70;
  const star = addStar(world, { mass: 1, x: 40, y: 30, composition }, rules);
  const p = formPlanets(world, rules, star, 1)[0]!;
  p.cls = 'rocky';
  p.distance = 1;
  p.heat = 0;
  p.bars = { iron: 0.1, rock: 0.4, water: 0, gases: 0.2, carbon: 0.02 };
  drainEvents(world);
  const first = sceneOf(world, rules, p)!.map;
  const center = Math.floor(first.rows / 2) * first.cols + Math.floor(first.cols / 2);
  paintSurface(world, rules, p, 'volcano', brushTiles(center, 6, first.cols, first.rows));
  const scene = sceneOf(world, rules, p)!;
  const tiles = [...scene.map.biome.keys()].filter((k) => scene.map.biome[k] === V);

  it('la textura no es un plato: la ladera tiene luz y sombra, y la lava solo está en la cima y las coladas', () => {
    expect(tiles.length).toBeGreaterThan(50);
    const colors = new Map<string, number>();
    for (const k of tiles) {
      volcano.paintTile!(scene, k, 4, (_x, _y, c) => colors.set(c, (colors.get(c) ?? 0) + 1));
    }
    const lava =
      (colors.get(LIFE_LOOK.volcanoLava) ?? 0) + (colors.get(LIFE_LOOK.volcanoGlow) ?? 0);
    const total = [...colors.values()].reduce((a, b) => a + b, 0);
    expect(lava / total).toBeLessThan(0.25);
    expect(colors.size).toBeGreaterThan(6);
  });

  it('en Pixi el icono del volcán va solo en la cima y la ladera lleva su color', () => {
    const looks = tileLooks({
      scene,
      seed: world.mapSeed,
      planetId: p.id,
      tileset: TILESET,
      palette: PALETTE,
      surface: rules.surface,
    });
    const withProp = tiles.filter(
      (k) => looks.prop[k]! >= 0 && looks.props[looks.prop[k]!] === 'volcano',
    );
    expect(withProp).toHaveLength(1);
    expect(new Set(tiles.map((k) => looks.fill[k])).size).toBeGreaterThan(2);
  });

  it('al tocar dice si es el cráter, una colada o la ladera', () => {
    const texts = new Set(
      tiles.map((k) =>
        volcano.describe!(
          scene,
          (k % scene.map.cols) + 0.5,
          Math.floor(k / scene.map.cols) + 0.5,
          0,
          { civName: () => undefined, cityName: () => '', reach: 1 },
        ),
      ),
    );
    expect(texts).toContain('Volcán activo: cráter');
    expect(texts).toContain('Volcán activo');
  });
});
