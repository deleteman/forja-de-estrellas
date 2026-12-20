// Cada cosa de la superficie en su módulo (render/surface/): volcanes que se distinguen, ciudades
// con forma según su etapa, y tocar lo que se mueve (peces, manadas, barcos) dice qué es. Más la
// resolución doble y la migración de las partidas guardadas.
import { describe, expect, it } from 'vitest';
import { rules } from '../src/rules/config';
import { SURFACE, type SurfaceMap } from '../src/rules/surface';
import { fishDots, herdDots, surfaceDecor } from '../src/rules/surfaceDecor';
import { LIFE_LOOK, STAGE_LOOKS, type LifeLayer } from '../src/rules/surfaceLife';
import { CITY_SHAPES, cityShape } from '../src/render/surface/cities';
import { boatAt } from '../src/render/surface/ports';
import { SURFACE_ENTITIES } from '../src/render/surface/registry';
import { volcano } from '../src/render/surface/volcano';
import { CREATURE_DOT_MAX, creatureDot, type DescribeEnv } from '../src/render/surface/types';
import { describeAt, drawLifeDetails } from '../src/render/surfaceCreatures';
import { sceneColors, type SceneCiv, type SurfaceScene } from '../src/render/surfaceScene';
import { paintScene } from '../src/render/surfaceTexture';
import { tilePoint } from '../src/render/screens/surfaceView';
import { MIGRATIONS, SAVE_VERSION, upscaleTile } from '../src/save/serialize';

const L = rules.surface.life;
const B = (id: string) => SURFACE.biomes.findIndex((b) => b.id === id);
const COLS = 40;
const ROWS = 20;
const at = (i: number, j: number) => j * COLS + i;

/** Mar en las columnas < 10, pasto el resto y un volcán en (30, 4). */
function scene(stageId = 'metals', rel = 1): SurfaceScene {
  const n = COLS * ROWS;
  const rel_ = new Float32Array(n);
  const biome = new Uint8Array(n);
  let seaCount = 0;
  for (let k = 0; k < n; k++) {
    const sea = k % COLS < 10;
    rel_[k] = sea ? -0.1 : 0.1;
    biome[k] = sea ? B('sea') : B('grass');
    if (sea) seaCount++;
  }
  biome[at(30, 4)] = B('volcano');
  const map: SurfaceMap = {
    cols: COLS,
    rows: ROWS,
    banded: false,
    rel: rel_,
    biome,
    seaCount,
    type: 'ocean',
    tempK: 288,
    water: 0.3,
  };
  const growth = new Int16Array(n).fill(-1);
  for (let k = 0; k < n; k++) if (k % COLS >= 10 && k !== at(30, 4)) growth[k] = B('grass');
  const layer: LifeLayer = {
    microbes: new Uint8Array(n),
    growth,
    cities: [
      { tile: at(10, 10), civId: 1, capital: true },
      { tile: at(30, 15), civId: 1, capital: false },
    ],
    owner: new Int32Array(n),
  };
  const civ: SceneCiv = { color: '#ff0000', look: STAGE_LOOKS[stageId] ?? null, rel };
  const civs = new Map([[1, civ]]);
  const decor = surfaceDecor(map, layer, () => civ, 1, 1, L, true);
  const colors = sceneColors(map, layer, civs, false, decor);
  return { key: 'k', map, layer, colors, civs, fallout: false, decor, microbeTiles: [] };
}

const ENV: DescribeEnv = {
  civName: (id) => (id === 1 ? 'Tarvi' : undefined),
  cityName: (tile) => `Ciudad${tile}`,
  reach: 0.8,
};

describe('cada cosa en su módulo', () => {
  it('la tabla tiene una entrada por cosa, sin ids repetidos', () => {
    const ids = SURFACE_ENTITIES.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of [
      'volcano',
      'forest',
      'fields',
      'town',
      'roads',
      'ports',
      'fish',
      'herds',
      'cities',
    ]) {
      expect(ids).toContain(id);
    }
  });
});

describe('volcanes', () => {
  it('se pintan distintos: cono de roca con lava', () => {
    const s = scene();
    const fills: string[] = [];
    const dot = (_x: number, _y: number, c: string) => fills.push(c);
    expect(volcano.paintTile!(s, at(30, 4), 4, dot)).toBe(true);
    expect(fills).toContain('#2a1e1c');
    expect(fills).toContain('#ff5a1a');
    expect(volcano.paintTile!(s, at(31, 4), 4, dot)).toBe(false);
  });

  it('brillan y echan humo, y al tocarlos dicen qué son', () => {
    const fills: string[] = [];
    const frame = { x: 0, y: 0, cw: 8, ch: 8, scroll: 0, width: COLS * 8 };
    let saw = false;
    for (let t = 0; t < 3 && !saw; t += 0.1) {
      fills.length = 0;
      drawLifeDetails(fakeCtx(fills), scene(), frame, t, () => false, {
        layer: 'under',
        creatures: true,
        shimmerShare: 0,
      });
      saw = fills.includes('#ffb040');
    }
    expect(saw).toBe(true);
    expect(describeAt(scene(), 30.5, 4.5, 0, ENV)).toBe('Volcán activo');
  });
});

describe('ciudades con forma según la etapa', () => {
  it('tienda en Tribus, chozas en Metales, pueblo y luego ciudad con torres', () => {
    expect(cityShape(0)).toBe(CITY_SHAPES[0]);
    expect(cityShape(1)).toBe(CITY_SHAPES[1]);
    expect(cityShape(2)).toBe(CITY_SHAPES[2]);
    expect(cityShape(6)).toBe(CITY_SHAPES[3]);
    // No son cuadrados: cada dibujo tiene huecos y crece.
    for (const shape of CITY_SHAPES) expect(shape.join('')).toContain('.');
    const area = (s: readonly string[]) => s.join('').replace(/\./g, '').length;
    for (let i = 1; i < CITY_SHAPES.length; i++) {
      expect(area(CITY_SHAPES[i]!)).toBeGreaterThan(area(CITY_SHAPES[i - 1]!));
    }
  });

  it('la capital lleva bandera y de noche se encienden sus ventanas', () => {
    const frame = { x: 0, y: 0, cw: 8, ch: 8, scroll: 0, width: COLS * 8 };
    const draw = (night: boolean) => {
      const fills: string[] = [];
      drawLifeDetails(fakeCtx(fills), scene('industrial', 2), frame, 0, () => night, {
        layer: 'over',
        creatures: true,
        shimmerShare: 0,
      });
      return fills;
    };
    expect(draw(false)).toContain('#ffd65a');
    expect(draw(false)).not.toContain('#ffe080');
    expect(draw(true)).toContain('#ffe080');
  });

  it('las casillas de la ciudad tienen casas en la textura', () => {
    const fills: string[] = [];
    paintScene(fakeCtx(fills), scene('industrial', 2));
    expect(fills).toContain('#d8d0c0');
  });
});

describe('peces, manadas y el brillo del mar de cerca', () => {
  it('siguen siendo puntitos: no crecen con el zoom (de cerca eran cuadrados sobre el mar)', () => {
    // Con microbios en el mar, que brilla a ratos.
    const s = { ...scene(), microbeTiles: [at(2, 2), at(4, 6), at(7, 3)] };
    const sizes = new Map<string, Set<number>>();
    const state: Record<string | symbol, unknown> = { fillStyle: '', globalAlpha: 1 };
    const ctx = new Proxy(state, {
      get(t, k) {
        if (k in t) return t[k];
        if (k === 'fillRect')
          return (_x: number, _y: number, w: number) => {
            const c = String(t.fillStyle);
            if (!sizes.has(c)) sizes.set(c, new Set());
            sizes.get(c)!.add(w);
          };
        return () => undefined;
      },
      set: (t, k, v) => ((t[k] = v), true),
    }) as unknown as CanvasRenderingContext2D;
    const cell = 48;
    const frame = { x: 0, y: 0, cw: cell, ch: cell, scroll: 0, width: COLS * cell };
    drawLifeDetails(ctx, s, frame, 1, () => false, {
      layer: 'under',
      creatures: true,
      shimmerShare: 1,
    });
    for (const color of [LIFE_LOOK.fish, LIFE_LOOK.herd, LIFE_LOOK.shimmer]) {
      const w = [...(sizes.get(color) ?? [])];
      expect(w.length, color).toBeGreaterThan(0);
      for (const x of w) expect(x, color).toBeLessThanOrEqual(CREATURE_DOT_MAX);
    }
    expect(creatureDot(cell / 4)).toBe(CREATURE_DOT_MAX);
    expect(creatureDot(1)).toBe(1);
  });
});

describe('tocar lo que hay en el mapa', () => {
  it('un banco de peces, una manada y un barco dicen qué son donde están ahora', () => {
    const s = scene();
    const t = 3.3;
    const f = s.decor.fish[0]!;
    const [fx, fy] = fishDots(f, t)[0]!;
    expect(describeAt(s, (f % COLS) + 0.5 + fx, Math.floor(f / COLS) + 0.5 + fy, t, ENV)).toBe(
      'Banco de peces',
    );
    const h = s.decor.herds[0]!;
    const [hx, hy] = herdDots(h, t)[0]!;
    expect(describeAt(s, (h % COLS) + 0.5 + hx, Math.floor(h / COLS) + 0.5 + hy, t, ENV)).toBe(
      'Manada de animales',
    );
    const port = s.decor.ports[0]!;
    const [bx, by] = boatAt(s.map, port.tile, t)!;
    expect(
      describeAt(s, (port.tile % COLS) + 0.5 + bx, Math.floor(port.tile / COLS) + 0.5 + by, t, ENV),
    ).toBe('Barco · Tarvi');
  });

  it('casillas de ciudad, campos y caminos dicen de quién son', () => {
    const s = scene();
    expect(describeAt(s, 10.5, 10.5, 0, ENV)).toBe(`Ciudad${at(10, 10)} (capital) · Tarvi`);
    const road = s.decor.roads.findIndex((v) => v === 1);
    expect(describeAt(s, (road % COLS) + 0.5, Math.floor(road / COLS) + 0.5, 0, ENV)).toMatch(
      /^Camino/,
    );
    const field = s.decor.fields.findIndex((v, k) => v === 1 && !s.decor.roads[k]);
    expect(describeAt(s, (field % COLS) + 0.5, Math.floor(field / COLS) + 0.5, 0, ENV)).toMatch(
      /^Campos de cultivo/,
    );
  });

  it('en el pasto vacío no hay nada que contar (lo dice el terreno)', () => {
    const s = scene();
    const empty = [...Array(COLS * ROWS).keys()].find(
      (k) =>
        k % COLS > 12 &&
        !s.decor.urban[k] &&
        !s.decor.fields[k] &&
        !s.decor.roads[k] &&
        s.map.biome[k] === B('grass') &&
        [...s.decor.herds].every(
          (hh) =>
            Math.abs((hh % COLS) - (k % COLS)) +
              Math.abs(Math.floor(hh / COLS) - Math.floor(k / COLS)) >
            4,
        ),
    )!;
    expect(describeAt(s, (empty % COLS) + 0.5, Math.floor(empty / COLS) + 0.5, 0, ENV)).toBeNull();
  });

  it('el punto tocado sale con decimales y da la vuelta a lo ancho', () => {
    const layout = { cell: 4, mapW: COLS * 4, mapH: ROWS * 4, top: 10 };
    expect(tilePoint(6, 16, layout, 0, COLS, ROWS)).toEqual([1.5, 1.5]);
    expect(tilePoint(2, 16, layout, COLS - 1, COLS, ROWS)![0]).toBeCloseTo(COLS - 0.5, 9);
    expect(tilePoint(2, 5, layout, 0, COLS, ROWS)).toBeNull();
  });
});

describe('resolución doble', () => {
  it('la superficie tiene 192 × 96 casillas', () => {
    expect([rules.surface.cols, rules.surface.rows]).toEqual([192, 96]);
  });

  it('cada casilla vieja de 96 × 48 son cuatro nuevas', () => {
    expect(upscaleTile(0)).toEqual([0, 1, 192, 193]);
    const k = 5 * 96 + 7;
    expect(upscaleTile(k)).toEqual([10 * 192 + 14, 10 * 192 + 15, 11 * 192 + 14, 11 * 192 + 15]);
  });

  it('la migración lleva las ediciones, el origen de la vida y las capitales a la rejilla nueva', () => {
    expect(SAVE_VERSION).toBeGreaterThanOrEqual(12);
    const old = {
      version: 11,
      world: {
        planets: [
          {
            id: 1,
            surface: { [String(5 * 96 + 7)]: 'crater' },
            life: { stage: 2, tile: 96 + 3, peoples: [{ civId: 1, tile: 2 * 96 + 4, since: 0 }] },
          },
        ],
      },
    };
    interface Migrated {
      version: number;
      world: {
        planets: Array<{
          surface: Record<string, string>;
          life: { tile: number; peoples: Array<{ tile: number }> };
        }>;
      };
    }
    const out = MIGRATIONS[11]!(old) as unknown as Migrated;
    expect(out.version).toBe(12);
    const p = out.world.planets[0]!;
    expect(
      Object.keys(p.surface)
        .map(Number)
        .sort((a, b) => a - b),
    ).toEqual(upscaleTile(5 * 96 + 7));
    expect(Object.values(p.surface)).toEqual(['crater', 'crater', 'crater', 'crater']);
    expect(p.life.tile).toBe(2 * 192 + 6);
    expect(p.life.peoples[0]!.tile).toBe(4 * 192 + 8);
  });
});

function fakeCtx(fills: string[] = []): CanvasRenderingContext2D {
  const state: Record<string | symbol, unknown> = { fillStyle: '', globalAlpha: 1 };
  return new Proxy(state, {
    get(t, k) {
      if (k in t) return t[k];
      if (k === 'fillRect') return () => fills.push(String(t.fillStyle));
      return () => undefined;
    },
    set: (t, k, v) => ((t[k] = v), true),
  }) as unknown as CanvasRenderingContext2D;
}
