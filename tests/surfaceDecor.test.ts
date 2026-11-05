// Vida más visible en la superficie: ciudades que crecen con la etapa, campos, caminos, puertos,
// peces y manadas. Todo puro y determinista (misma semilla, mismo sitio), con sus números de
// rules.json. Y lo que se dibuja: textura y luces.
import { describe, expect, it } from 'vitest';
import { rules } from '../src/rules/config';
import { SURFACE, type SurfaceMap } from '../src/rules/surface';
import {
  fishDots,
  herdDots,
  roadTiles,
  shimmerOn,
  surfaceDecor,
  type DecorStage,
} from '../src/rules/surfaceDecor';
import { STAGE_LOOKS, tileDistance, type City, type LifeLayer } from '../src/rules/surfaceLife';
import { drawLifeDetails } from '../src/render/surfaceCreatures';
import { sceneColors, type SceneCiv, type SurfaceScene } from '../src/render/surfaceScene';
import { isForest, paintScene } from '../src/render/surfaceTexture';

const L = rules.surface.life;
const B = (id: string) => SURFACE.biomes.findIndex((b) => b.id === id);
const COLS = 40;
const ROWS = 20;

/** Un mapa de prueba: mar a la izquierda (columnas < 10), tierra de pasto el resto. */
function testMap(): SurfaceMap {
  const n = COLS * ROWS;
  const rel = new Float32Array(n);
  const biome = new Uint8Array(n);
  let seaCount = 0;
  for (let k = 0; k < n; k++) {
    const sea = k % COLS < 10;
    rel[k] = sea ? -0.1 : 0.1;
    biome[k] = sea ? B('sea') : B('grass');
    if (sea) seaCount++;
  }
  return {
    cols: COLS,
    rows: ROWS,
    banded: false,
    rel,
    biome,
    seaCount,
    type: 'ocean',
    tempK: 288,
    water: 0.3,
  };
}

function testLayer(cities: City[], grass = true): LifeLayer {
  const n = COLS * ROWS;
  const growth = new Int16Array(n).fill(-1);
  if (grass) for (let k = 0; k < n; k++) if (k % COLS >= 10) growth[k] = B('grass');
  return { microbes: new Uint8Array(n), growth, cities, owner: new Int32Array(n) };
}

const at = (i: number, j: number) => j * COLS + i;
const stage = (id: string, rel: number): DecorStage => ({ rel, look: STAGE_LOOKS[id] ?? null });

describe('ciudades más grandes según su etapa', () => {
  it('crecen con la etapa (cityRadius de rules.json), redondeadas e irregulares, no cuadradas', () => {
    const map = testMap();
    const city = { tile: at(25, 10), civId: 1, capital: true };
    const tilesAt = (rel: number) => {
      const d = surfaceDecor(map, testLayer([city]), () => stage('tribes', rel), 1, 1, L, false);
      return [...d.urban.keys()].filter((k) => d.urban[k] === 1);
    };
    const small = tilesAt(0);
    const big = tilesAt(L.cityRadius.length - 1);
    const rMax = L.cityRadius.at(-1)!;
    expect(big.length).toBeGreaterThan(small.length);
    expect(big.length).toBeLessThan((2 * rMax + 1) ** 2);
    expect(big).toContain(city.tile);
    // Las cuatro de al lado siempre; ninguna más allá de su radio.
    for (const k of [at(24, 10), at(26, 10), at(25, 9), at(25, 11)]) expect(big).toContain(k);
    for (const k of big) expect(tileDistance(k, city.tile, COLS)).toBeLessThanOrEqual(rMax);
    // Con otra semilla, otra forma.
    const other = surfaceDecor(map, testLayer([city]), () => stage('tribes', 6), 7, 1, L, false);
    expect([...other.urban.keys()].filter((k) => other.urban[k] === 1)).not.toEqual(big);
  });

  it('una ciudad de costa no se mete en el mar', () => {
    const map = testMap();
    const city = { tile: at(10, 10), civId: 1, capital: true };
    const d = surfaceDecor(map, testLayer([city]), () => stage('space', 5), 1, 1, L, false);
    for (let k = 0; k < d.urban.length; k++)
      if (d.urban[k]) expect(map.rel[k]).toBeGreaterThanOrEqual(0);
  });
});

describe('campos, caminos y puertos', () => {
  it('campos alrededor de la ciudad solo en las etapas con `fields` (Tribus sí, Industrial no)', () => {
    const map = testMap();
    const city = { tile: at(25, 10), civId: 1, capital: true };
    const tribes = surfaceDecor(map, testLayer([city]), () => stage('tribes', 0), 1, 1, L, false);
    expect(tribes.fields.some((v) => v === 1)).toBe(true);
    for (let k = 0; k < tribes.fields.length; k++) {
      if (!tribes.fields[k]) continue;
      expect(tribes.urban[k]).toBe(0);
      expect(tileDistance(k, city.tile, COLS)).toBeLessThanOrEqual(
        L.cityRadius[0]! + L.fieldRadius,
      );
    }
    const industrial = surfaceDecor(
      map,
      testLayer([city]),
      () => stage('industrial', 2),
      1,
      1,
      L,
      false,
    );
    expect(industrial.fields.some((v) => v === 1)).toBe(false);
  });

  it('caminos entre las ciudades de una misma civilización desde la Edad de los metales', () => {
    const map = testMap();
    const cities = [
      { tile: at(15, 5), civId: 1, capital: true },
      { tile: at(35, 15), civId: 1, capital: false },
    ];
    const metals = surfaceDecor(map, testLayer(cities), () => stage('metals', 1), 1, 1, L, false);
    const roads = [...metals.roads].filter((v) => v === 1).length;
    expect(roads).toBeGreaterThan(10);
    const tribes = surfaceDecor(map, testLayer(cities), () => stage('tribes', 0), 1, 1, L, false);
    expect(tribes.roads.some((v) => v === 1)).toBe(false);
    // Ciudades de civilizaciones distintas no se unen.
    const two = cities.map((c, i) => ({ ...c, civId: i + 1 }));
    const apart = surfaceDecor(map, testLayer(two), () => stage('metals', 1), 1, 1, L, false);
    expect(apart.roads.some((v) => v === 1)).toBe(false);
  });

  it('un camino va por el lado más corto, dando la vuelta al mapa si conviene', () => {
    const road = roadTiles(at(1, 3), at(38, 3), COLS);
    expect(road).toHaveLength(4);
    expect(road.map((k) => k % COLS)).toEqual([1, 0, 39, 38]);
  });

  it('puerto en el mar junto a una ciudad de costa (con `ports`)', () => {
    const map = testMap();
    const coastal = { tile: at(10, 10), civId: 1, capital: true };
    const d = surfaceDecor(map, testLayer([coastal]), () => stage('metals', 1), 1, 1, L, false);
    expect(d.ports).toHaveLength(1);
    expect(map.rel[d.ports[0]!.tile]).toBeLessThan(0);
    const inland = { tile: at(30, 10), civId: 1, capital: true };
    expect(
      surfaceDecor(map, testLayer([inland]), () => stage('metals', 1), 1, 1, L, false).ports,
    ).toEqual([]);
  });
});

describe('peces y manadas', () => {
  it('solo con vida compleja; peces en el mar de la costa y manadas en el pasto, separados', () => {
    const map = testMap();
    const none = surfaceDecor(map, testLayer([]), () => null, 1, 1, L, false);
    expect(none.fish).toEqual([]);
    expect(none.herds).toEqual([]);
    const d = surfaceDecor(map, testLayer([]), () => null, 1, 1, L, true);
    expect(d.fish.length).toBeGreaterThan(0);
    expect(d.fish.length).toBeLessThanOrEqual(L.fishSchools);
    expect(d.herds.length).toBeGreaterThan(0);
    expect(d.herds.length).toBeLessThanOrEqual(L.herds);
    // Costa: la columna 9, y la 0 (el mapa da la vuelta: al otro lado está la tierra de la 39).
    for (const k of d.fish) expect([0, 9]).toContain(k % COLS);
    for (const k of d.herds) expect(map.biome[k]).toBe(B('grass'));
    for (const list of [d.fish, d.herds]) {
      for (const a of list)
        for (const b of list)
          if (a !== b) expect(tileDistance(a, b, COLS)).toBeGreaterThanOrEqual(L.decorSpacing);
    }
  });

  it('son deterministas: misma semilla, mismo sitio; otra semilla, otro sitio', () => {
    const map = testMap();
    const a = surfaceDecor(map, testLayer([]), () => null, 1, 1, L, true);
    const b = surfaceDecor(map, testLayer([]), () => null, 1, 1, L, true);
    const c = surfaceDecor(map, testLayer([]), () => null, 2, 1, L, true);
    expect(b.herds).toEqual(a.herds);
    expect(b.fish).toEqual(a.fish);
    expect([...c.herds, ...c.fish]).not.toEqual([...a.herds, ...a.fish]);
  });

  it('se mueven con el tiempo sin alejarse de su sitio, igual en cada fotograma', () => {
    for (const dots of [fishDots, herdDots]) {
      expect(dots(123, 5)).toEqual(dots(123, 5));
      expect(dots(123, 5)).not.toEqual(dots(123, 9));
      for (let t = 0; t < 50; t += 3.7) {
        for (const [dx, dy] of dots(123, t)) {
          expect(Math.abs(dx)).toBeLessThan(2);
          expect(Math.abs(dy)).toBeLessThan(2);
        }
      }
    }
  });

  it('el mar brilla a ratos: más o menos shimmerShare de las casillas a la vez', () => {
    const on = Array.from({ length: 2000 }, (_, k) => shimmerOn(k, 12.3, L.shimmerShare)).filter(
      Boolean,
    ).length;
    expect(on / 2000).toBeGreaterThan(L.shimmerShare * 0.5);
    expect(on / 2000).toBeLessThan(L.shimmerShare * 1.5);
  });

  it('un gigante no tiene nada de esto', () => {
    const map = { ...testMap(), banded: true };
    const d = surfaceDecor(
      map,
      testLayer([{ tile: at(25, 10), civId: 1, capital: true }]),
      () => stage('space', 5),
      1,
      1,
      L,
      true,
    );
    expect([d.fish, d.herds, d.ports]).toEqual([[], [], []]);
    expect(d.urban.some((v) => v !== 0)).toBe(false);
  });
});

describe('lo que se dibuja', () => {
  function scene(stageId: string, rel: number): SurfaceScene {
    const map = testMap();
    const layer = testLayer([
      { tile: at(15, 5), civId: 1, capital: true },
      { tile: at(35, 15), civId: 1, capital: false },
    ]);
    layer.growth[at(30, 2)] = B('forest');
    const civ: SceneCiv = { color: '#ff0000', look: STAGE_LOOKS[stageId] ?? null, rel };
    const civs = new Map([[1, civ]]);
    const decor = surfaceDecor(map, layer, () => civ, 1, 1, L, true);
    const colors = sceneColors(map, layer, civs, false, decor);
    return { key: 'k', map, layer, colors, civs, fallout: false, decor, microbeTiles: [at(2, 2)] };
  }

  it('ciudades, caminos y campos tienen su color en la escena (y la miniatura)', () => {
    const s = scene('metals', 1);
    const road = s.decor.roads.findIndex((v) => v === 1);
    const field = s.decor.fields.findIndex((v) => v === 1);
    expect(s.colors[road]).toBe('#8a7452');
    expect(s.colors[field]).toBe('#c8b04a');
    expect(s.colors[at(15, 5)]).not.toBe(s.colors[at(20, 18)]);
  });

  it('la textura pone árboles en el bosque y surcos en los campos', () => {
    const s = scene('tribes', 0);
    expect(isForest(s, at(30, 2))).toBe(true);
    expect(isForest(s, at(15, 5))).toBe(false);
    const fills: string[] = [];
    paintScene(fakeCtx(fills), s);
    expect(fills).toContain('#1f5a2a');
    expect(fills).toContain('#9a8a32');
  });

  it('de noche, más luces cuanto más avanzada la ciudad; de día, ninguna', () => {
    // Luces que se encienden de noche: lo que se pinta de su color de luz de más que de día.
    const lights = (stageId: string, rel: number) => {
      const s = scene(stageId, rel);
      const light = STAGE_LOOKS[stageId]!.light;
      const count = (night: boolean) => {
        const fills: string[] = [];
        const frame = { x: 0, y: 0, cw: 4, ch: 4, scroll: 0, width: COLS * 4 };
        drawLifeDetails(fakeCtx(fills), s, frame, 1, () => night, {
          layer: 'over',
          creatures: false,
          shimmerShare: 0,
        });
        return fills.filter((c) => c === light).length;
      };
      return count(true) - count(false);
    };
    expect(lights('tribes', 0)).toBeGreaterThan(0);
    expect(lights('space', 5)).toBeGreaterThan(lights('tribes', 0));
  });

  it('peces, manadas, brillo y barcos se dibujan', () => {
    const fills: string[] = [];
    const frame = { x: 0, y: 0, cw: 4, ch: 4, scroll: 0, width: COLS * 4 };
    drawLifeDetails(fakeCtx(fills), scene('metals', 1), frame, 1, () => false, {
      layer: 'under',
      creatures: true,
      shimmerShare: 1,
    });
    for (const color of ['#d8f0ff', '#f2e2b8', '#8affd8']) expect(fills).toContain(color);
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
